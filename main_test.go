package main

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"filippo.io/age"
	"github.com/yetanotherchris/rclone-web/internal/creds"
	"github.com/yetanotherchris/rclone-web/internal/secret"
)

type memCredStore struct {
	data map[string]string
}

func newMemCredStore() *memCredStore {
	return &memCredStore{data: make(map[string]string)}
}

func (m *memCredStore) Get(key string) (string, error) {
	v, ok := m.data[key]
	if !ok {
		return "", fmt.Errorf("not found: %s", key)
	}
	return v, nil
}

func (m *memCredStore) Set(key, val string) error {
	m.data[key] = val
	return nil
}

func (m *memCredStore) Delete(key string) error {
	if _, ok := m.data[key]; !ok {
		return fmt.Errorf("not found: %s", key)
	}
	delete(m.data, key)
	return nil
}

func scriptedPasswords(responses ...string) func(string) (string, error) {
	i := 0
	return func(prompt string) (string, error) {
		if i >= len(responses) {
			return "", fmt.Errorf("unexpected password prompt: %q", prompt)
		}
		pw := responses[i]
		i++
		return pw, nil
	}
}

func TestChangePassword_FullPassword(t *testing.T) {
	dir := t.TempDir()
	cfgPath := filepath.Join(dir, "rcloneweb.yml.age")
	wantYAML := []byte("rclone:\n  providers: {}\n  jobs: []\n")

	if err := secret.Encrypt(cfgPath, "old-secret-pass", wantYAML); err != nil {
		t.Fatalf("seed encrypt: %v", err)
	}

	store := newMemCredStore()
	var out bytes.Buffer
	err := changePassword(
		cfgPath, "",
		scriptedPasswords("old-secret-pass", "new-secret-pass", "new-secret-pass"),
		strings.NewReader("n\n"),
		&out,
		store,
	)
	if err != nil {
		t.Fatalf("changePassword failed: %v", err)
	}

	if _, err := secret.Decrypt(cfgPath, "old-secret-pass"); err == nil {
		t.Fatal("expected old password to fail decryption")
	}
	got, err := secret.Decrypt(cfgPath, "new-secret-pass")
	if err != nil {
		t.Fatalf("decrypt with new password failed: %v", err)
	}
	if !bytes.Equal(got, wantYAML) {
		t.Fatalf("decrypted content mismatch: got %q, want %q", got, wantYAML)
	}
	if len(store.data) != 0 {
		t.Fatalf("expected empty credential store, got %v", store.data)
	}
}

func TestChangePassword_ShortPasswordEnableAndDisable(t *testing.T) {
	dir := t.TempDir()
	cfgPath := filepath.Join(dir, "rcloneweb.yml.age")
	wantYAML := []byte("rclone:\n  providers: {}\n")
	key := creds.CredKey(cfgPath)

	if err := secret.Encrypt(cfgPath, "old-password-123", wantYAML); err != nil {
		t.Fatalf("seed encrypt: %v", err)
	}

	store := newMemCredStore()
	// Pre-populate short password for the old passphrase (4 chars: "old-")
	_ = store.Set(key, "4:password-123")

	// 1) Authenticate using the OLD short password, set new password + enable 5-char short password.
	var out bytes.Buffer
	err := changePassword(
		cfgPath, "",
		scriptedPasswords("old-", "brand-new-pass", "brand-new-pass"),
		strings.NewReader("y\n5\n"),
		&out,
		store,
	)
	if err != nil {
		t.Fatalf("changePassword (enable short) failed: %v", err)
	}

	gotCred, err := store.Get(key)
	if err != nil {
		t.Fatalf("expected short password suffix in store: %v", err)
	}
	if gotCred != "5:-new-pass" {
		t.Fatalf("stored suffix = %q, want %q", gotCred, "5:-new-pass")
	}
	assembled := assembleFromStore(store, cfgPath, "brand")
	if _, err := secret.Decrypt(cfgPath, assembled); err != nil {
		t.Fatalf("decrypt with assembled short password failed: %v", err)
	}

	// 2) Change password again and disable short password -> stale entry should be deleted.
	out.Reset()
	err = changePassword(
		cfgPath, "",
		scriptedPasswords("brand", "final-passphrase", "final-passphrase"),
		strings.NewReader("n\n"),
		&out,
		store,
	)
	if err != nil {
		t.Fatalf("changePassword (disable short) failed: %v", err)
	}
	if _, err := store.Get(key); err == nil {
		t.Fatal("expected previous short password to be deleted from credential store")
	}
	if _, err := secret.Decrypt(cfgPath, "final-passphrase"); err != nil {
		t.Fatalf("decrypt with final passphrase failed: %v", err)
	}
}

func TestChangePassword_KeyFileToPassphrase(t *testing.T) {
	dir := t.TempDir()
	cfgPath := filepath.Join(dir, "rcloneweb.yml.age")
	keyPath := filepath.Join(dir, "key.age")
	wantYAML := []byte("rclone:\n  jobs: []\n")

	id, err := age.GenerateX25519Identity()
	if err != nil {
		t.Fatalf("generate identity: %v", err)
	}
	keyContent := fmt.Sprintf("# public key: %s\n%s\n", id.Recipient().String(), id.String())
	if err := os.WriteFile(keyPath, []byte(keyContent), 0600); err != nil {
		t.Fatalf("write key file: %v", err)
	}
	if err := secret.EncryptAuto(cfgPath, keyContent, wantYAML); err != nil {
		t.Fatalf("seed encrypt with key file: %v", err)
	}

	store := newMemCredStore()
	var out bytes.Buffer
	err = changePassword(
		cfgPath, keyPath,
		scriptedPasswords("migrated-pass", "migrated-pass"),
		strings.NewReader("n\n"),
		&out,
		store,
	)
	if err != nil {
		t.Fatalf("changePassword from key-file failed: %v", err)
	}

	got, err := secret.Decrypt(cfgPath, "migrated-pass")
	if err != nil {
		t.Fatalf("decrypt with new passphrase failed: %v", err)
	}
	if !bytes.Equal(got, wantYAML) {
		t.Fatalf("decrypted content mismatch: got %q, want %q", got, wantYAML)
	}
}

func TestChangePassword_ErrorsLeaveConfigUntouched(t *testing.T) {
	dir := t.TempDir()
	cfgPath := filepath.Join(dir, "rcloneweb.yml.age")
	wantYAML := []byte("rclone:\n  jobs: []\n")

	if err := secret.Encrypt(cfgPath, "original-pass", wantYAML); err != nil {
		t.Fatalf("seed encrypt: %v", err)
	}

	cases := []struct {
		name      string
		cfg       string
		passwords []string
		stdin     string
		wantErr   string
	}{
		{
			name:    "missing config",
			cfg:     filepath.Join(dir, "does-not-exist.yml.age"),
			wantErr: "does not exist",
		},
		{
			name:      "wrong current password",
			cfg:       cfgPath,
			passwords: []string{"wrong-pass"},
			wantErr:   "current password did not decrypt config",
		},
		{
			name:      "empty new password",
			cfg:       cfgPath,
			passwords: []string{"original-pass", ""},
			wantErr:   "new password cannot be empty",
		},
		{
			name:      "mismatched confirmation",
			cfg:       cfgPath,
			passwords: []string{"original-pass", "new-pass-1", "new-pass-2"},
			wantErr:   "passwords do not match",
		},
		{
			name:      "invalid short password length",
			cfg:       cfgPath,
			passwords: []string{"original-pass", "short", "short"},
			stdin:     "y\n5\n",
			wantErr:   "must be less than full password length",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := newMemCredStore()
			var out bytes.Buffer
			err := changePassword(
				tc.cfg, "",
				scriptedPasswords(tc.passwords...),
				strings.NewReader(tc.stdin),
				&out,
				store,
			)
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("got err=%v, want substring %q", err, tc.wantErr)
			}
			// Original file must still decrypt with the original password.
			got, decErr := secret.Decrypt(cfgPath, "original-pass")
			if decErr != nil || !bytes.Equal(got, wantYAML) {
				t.Fatalf("config file was unexpectedly modified: err=%v", decErr)
			}
		})
	}
}

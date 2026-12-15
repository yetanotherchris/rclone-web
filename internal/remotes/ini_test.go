package remotes

import (
	"crypto/aes"
	"crypto/cipher"
	"encoding/base64"
	"strings"
	"testing"

	"github.com/yetanotherchris/rclone-web/internal/config"
)

// revealForTest decodes an rclone-obscured password using the same fixed key
// as internal/obscure so tests can verify round-trip obfuscation.
func revealForTest(t *testing.T, obscured string) string {
	t.Helper()
	cryptKey := []byte{
		0x9c, 0x93, 0x5b, 0x48, 0x73, 0x0a, 0x55, 0x4d,
		0x6b, 0xfd, 0x7c, 0x63, 0xc8, 0x86, 0xa9, 0x2b,
		0xd3, 0x90, 0x19, 0x8e, 0xb8, 0x12, 0x8a, 0xfb,
		0xf4, 0xde, 0x16, 0x2b, 0x8b, 0x95, 0xf6, 0x38,
	}
	raw, err := base64.RawURLEncoding.DecodeString(obscured)
	if err != nil {
		t.Fatalf("base64 decode obscured value %q: %v", obscured, err)
	}
	if len(raw) < aes.BlockSize {
		t.Fatalf("obscured value too short: %d bytes", len(raw))
	}
	block, err := aes.NewCipher(cryptKey)
	if err != nil {
		t.Fatalf("aes.NewCipher: %v", err)
	}
	out := make([]byte, len(raw)-aes.BlockSize)
	cipher.NewCTR(block, raw[:aes.BlockSize]).XORKeyStream(out, raw[aes.BlockSize:])
	return string(out)
}

func TestToRcloneINI_empty(t *testing.T) {
	src := &EnvVarSource{}
	if got := src.ToRcloneINI(nil); got != "" {
		t.Errorf("nil providers: got %q, want empty string", got)
	}
	if got := src.ToRcloneINI(map[string]config.Provider{}); got != "" {
		t.Errorf("empty providers: got %q, want empty string", got)
	}
}

func TestToRcloneINI_sortedSectionsAndKeys(t *testing.T) {
	src := &EnvVarSource{}
	providers := map[string]config.Provider{
		"zeta": {
			Type: "s3",
			Extra: map[string]string{
				"region":   "us-east-1",
				"endpoint": "https://s3.example.com",
				"provider": "AWS",
			},
		},
		"alpha": {
			Type: "local",
		},
		"mid": {
			Type: "b2",
			Extra: map[string]string{
				"key":     "k123",
				"account": "acc1",
			},
		},
	}

	got := src.ToRcloneINI(providers)
	want := "[alpha]\n" +
		"type = local\n" +
		"\n" +
		"[mid]\n" +
		"type = b2\n" +
		"account = acc1\n" +
		"key = k123\n" +
		"\n" +
		"[zeta]\n" +
		"type = s3\n" +
		"endpoint = https://s3.example.com\n" +
		"provider = AWS\n" +
		"region = us-east-1\n"

	if got != want {
		t.Errorf("ToRcloneINI mismatch:\ngot:\n%s\nwant:\n%s", got, want)
	}
}

func TestToRcloneINI_obscuresPasswordFields(t *testing.T) {
	src := &EnvVarSource{
		PasswordFields: map[string]map[string]bool{
			"crypt": {
				"password":  true,
				"password2": true,
			},
		},
	}
	providers := map[string]config.Provider{
		"secret": {
			Type: "crypt",
			Extra: map[string]string{
				"remote":    "b2:bucket",
				"password":  "my-super-secret",
				"password2": "", // empty password should stay empty, not obscured
			},
		},
	}

	got := src.ToRcloneINI(providers)
	lines := strings.Split(strings.TrimSuffix(got, "\n"), "\n")
	if len(lines) != 5 {
		t.Fatalf("expected 5 lines, got %d:\n%s", len(lines), got)
	}
	if lines[0] != "[secret]" {
		t.Errorf("line 0 = %q, want [secret]", lines[0])
	}
	if lines[1] != "type = crypt" {
		t.Errorf("line 1 = %q, want type = crypt", lines[1])
	}
	if !strings.HasPrefix(lines[2], "password = ") {
		t.Fatalf("line 2 = %q, want prefix 'password = '", lines[2])
	}
	obsVal := strings.TrimPrefix(lines[2], "password = ")
	if obsVal == "my-super-secret" {
		t.Errorf("password was not obscured")
	}
	if revealed := revealForTest(t, obsVal); revealed != "my-super-secret" {
		t.Errorf("revealed password = %q, want %q", revealed, "my-super-secret")
	}
	if lines[3] != "password2 = " {
		t.Errorf("empty password2 should not be obscured; got %q", lines[3])
	}
	if lines[4] != "remote = b2:bucket" {
		t.Errorf("line 4 = %q, want remote = b2:bucket", lines[4])
	}
}

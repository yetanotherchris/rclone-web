package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/yetanotherchris/rclone-web/internal/config"
	"github.com/yetanotherchris/rclone-web/internal/remotes"
	"github.com/yetanotherchris/rclone-web/internal/secret"
)

func newTestServer(t *testing.T, initial *config.RcloneConfig) (*Server, *http.ServeMux, string, string) {
	t.Helper()
	dir := t.TempDir()
	cfgPath := filepath.Join(dir, "rcloneweb.yml.age")
	passphrase := "test-passphrase-1234"

	raw, err := config.MarshalConfig(initial)
	if err != nil {
		t.Fatalf("MarshalConfig: %v", err)
	}
	if err := secret.EncryptAuto(cfgPath, passphrase, raw); err != nil {
		t.Fatalf("EncryptAuto: %v", err)
	}

	appCfg := &config.AppConfig{
		ConfigPath:         cfgPath,
		BindAddr:           "127.0.0.1",
		Port:               0,
		IdleTimeoutSeconds: 300,
		RclonePath:         "nonexistent-rclone-binary-for-unit-test",
	}
	s := New(appCfg, fstest.MapFS{}, func(prefix string) (string, error) {
		return prefix, nil
	}, 0)
	if err := s.AutoUnlock(passphrase); err != nil {
		t.Fatalf("AutoUnlock: %v", err)
	}

	mux := http.NewServeMux()
	s.registerRoutes(mux)
	return s, mux, cfgPath, passphrase
}

func TestConfigYAML_GetAndPut(t *testing.T) {
	initial := &config.RcloneConfig{
		Rclone: config.RcloneSection{
			Flags: "--fast-list",
			Providers: map[string]config.Provider{
				"b2": {
					Type:  "b2",
					Extra: map[string]string{"account": "acc1", "key": "key1"},
				},
			},
			Jobs: []config.Job{
				{
					ID:           "job-one",
					Name:         "Backup",
					SourcePath:   "/src",
					DestProvider: "b2",
					DestPath:     "bucket/dst",
					Command:      "copy",
				},
			},
		},
	}

	_, mux, cfgPath, passphrase := newTestServer(t, initial)

	// 1. GET /api/config/yaml
	req := httptest.NewRequest(http.MethodGet, "/api/config/yaml", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/config/yaml status = %d, want 200; body=%s", rec.Code, rec.Body.String())
	}
	var getResp struct {
		YAML string `json:"yaml"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &getResp); err != nil {
		t.Fatalf("decode GET response: %v", err)
	}
	if !strings.Contains(getResp.YAML, "flags: --fast-list") || !strings.Contains(getResp.YAML, "account: acc1") {
		t.Errorf("GET yaml missing expected content:\n%s", getResp.YAML)
	}

	// 2. PUT /api/config/yaml with updated valid YAML
	updatedYAML := `rclone-web:
  flags: "--transfers 4"
  providers:
    s3:
      type: s3
      provider: AWS
      region: eu-west-1
  jobs:
    - id: job-two
      name: "New Job"
      source_path: "/data"
      dest_provider: "s3"
      dest_path: "my-bucket/data"
      command: sync
`
	bodyBytes, _ := json.Marshal(map[string]string{"yaml": updatedYAML})
	req = httptest.NewRequest(http.MethodPut, "/api/config/yaml", bytes.NewReader(bodyBytes))
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("PUT /api/config/yaml status = %d, want 200; body=%s", rec.Code, rec.Body.String())
	}
	var putResp struct {
		OK bool `json:"ok"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &putResp); err != nil {
		t.Fatalf("decode PUT response: %v", err)
	}
	if !putResp.OK {
		t.Errorf("PUT response ok = false, want true")
	}

	// 3. Verify re-encryption persisted to disk
	decrypted, err := secret.DecryptAuto(cfgPath, passphrase)
	if err != nil {
		t.Fatalf("DecryptAuto after PUT: %v", err)
	}
	persisted, err := config.ParseConfigStrict(decrypted)
	if err != nil {
		t.Fatalf("ParseConfigStrict on persisted config: %v", err)
	}
	if persisted.Rclone.Flags != "--transfers 4" {
		t.Errorf("persisted flags = %q, want %q", persisted.Rclone.Flags, "--transfers 4")
	}
	if _, ok := persisted.Rclone.Providers["s3"]; !ok {
		t.Errorf("persisted providers missing s3: %#v", persisted.Rclone.Providers)
	}
	if len(persisted.Rclone.Jobs) != 1 || persisted.Rclone.Jobs[0].ID != "job-two" {
		t.Errorf("persisted jobs = %#v, want single job-two", persisted.Rclone.Jobs)
	}
}

func TestConfigYAML_PutInvalidDoesNotMutateOrWrite(t *testing.T) {
	initial := &config.RcloneConfig{
		Rclone: config.RcloneSection{
			Flags: "--original",
			Providers: map[string]config.Provider{
				"local": {Type: "local"},
			},
			Jobs: []config.Job{},
		},
	}

	s, mux, cfgPath, _ := newTestServer(t, initial)
	diskBefore, err := os.ReadFile(cfgPath)
	if err != nil {
		t.Fatalf("ReadFile before: %v", err)
	}

	cases := []struct {
		name string
		yaml string
	}{
		{"empty", ""},
		{"whitespace", "   \n  "},
		{"scalar", "just a string"},
		{"invalid syntax", "rclone-web:\n  jobs: [broken"},
		{"unknown field", "rclone-web:\n  unknown_key: true\n"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			bodyBytes, _ := json.Marshal(map[string]string{"yaml": tc.yaml})
			req := httptest.NewRequest(http.MethodPut, "/api/config/yaml", bytes.NewReader(bodyBytes))
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)

			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400; body=%s", rec.Code, rec.Body.String())
			}
			var errResp struct {
				Error string `json:"error"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &errResp); err != nil {
				t.Fatalf("decode error response: %v", err)
			}
			if errResp.Error == "" {
				t.Errorf("expected non-empty error message in response")
			}
			if s.rcCfg.Rclone.Flags != "--original" {
				t.Errorf("in-memory config mutated: flags = %q, want --original", s.rcCfg.Rclone.Flags)
			}
			diskAfter, err := os.ReadFile(cfgPath)
			if err != nil {
				t.Fatalf("ReadFile after: %v", err)
			}
			if !bytes.Equal(diskBefore, diskAfter) {
				t.Errorf("config file on disk was modified on invalid PUT")
			}
		})
	}
}

func TestConfigYAML_PutSaveFailureRestoresPreviousConfig(t *testing.T) {
	initial := &config.RcloneConfig{
		Rclone: config.RcloneSection{
			Flags:     "--keep-me",
			Providers: map[string]config.Provider{},
			Jobs:      []config.Job{},
		},
	}

	s, mux, _, _ := newTestServer(t, initial)
	// Point ConfigPath at a non-existent directory so saveConfig() fails.
	s.cfg.ConfigPath = filepath.Join(t.TempDir(), "no-such-dir", "rcloneweb.yml.age")

	bodyBytes, _ := json.Marshal(map[string]string{"yaml": "rclone-web:\n  flags: --new\n"})
	req := httptest.NewRequest(http.MethodPut, "/api/config/yaml", bytes.NewReader(bodyBytes))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", rec.Code, rec.Body.String())
	}
	if s.rcCfg.Rclone.Flags != "--keep-me" {
		t.Errorf("s.rcCfg was not restored on save failure: got flags=%q, want --keep-me", s.rcCfg.Rclone.Flags)
	}
}

func TestConfigEndpoints_LockedReturns401(t *testing.T) {
	initial := config.EmptyRcloneConfig()
	s, mux, _, _ := newTestServer(t, initial)
	// Simulate locked state (rcCfg == nil) while keyFileMode bypasses session middleware.
	s.mu.Lock()
	s.rcCfg = nil
	s.mu.Unlock()

	for _, tc := range []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodGet, "/api/config/yaml", ""},
		{http.MethodPut, "/api/config/yaml", `{"yaml":"rclone-web:\n  flags: --fast-list\n"}`},
		{http.MethodGet, "/api/config/rclone-ini", ""},
	} {
		req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s %s when locked: status = %d, want 401", tc.method, tc.path, rec.Code)
		}
	}
}

func TestConfigRcloneINI_Get(t *testing.T) {
	initial := &config.RcloneConfig{
		Rclone: config.RcloneSection{
			Providers: map[string]config.Provider{
				"b2": {
					Type:  "b2",
					Extra: map[string]string{"key": "mykey", "account": "myacc"},
				},
				"cryptremote": {
					Type:  "crypt",
					Extra: map[string]string{"remote": "b2:bucket", "password": "secret"},
				},
			},
			Jobs: []config.Job{},
		},
	}

	s, mux, _, _ := newTestServer(t, initial)
	s.src = &remotes.EnvVarSource{
		PasswordFields: map[string]map[string]bool{
			"crypt": {"password": true},
		},
	}

	req := httptest.NewRequest(http.MethodGet, "/api/config/rclone-ini", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/config/rclone-ini status = %d, want 200; body=%s", rec.Code, rec.Body.String())
	}
	var resp struct {
		INI string `json:"ini"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode INI response: %v", err)
	}
	wantPrefix := "[b2]\ntype = b2\naccount = myacc\nkey = mykey\n\n[cryptremote]\ntype = crypt\npassword = "
	if !strings.HasPrefix(resp.INI, wantPrefix) {
		t.Errorf("INI output mismatch:\ngot:\n%s\nwant prefix:\n%s", resp.INI, wantPrefix)
	}
	if strings.Contains(resp.INI, "password = secret") {
		t.Errorf("crypt password was not obscured in INI output:\n%s", resp.INI)
	}
	if !strings.HasSuffix(resp.INI, "\nremote = b2:bucket\n") {
		t.Errorf("INI output missing remote line:\n%s", resp.INI)
	}
}

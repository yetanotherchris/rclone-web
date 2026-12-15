package config

import (
	"testing"
)

func TestParseConfig(t *testing.T) {
	yml := `
rclone-web:
  flags: "--fast-list --transfers 8"
  providers:
    b2:
      type: b2
      account: myaccount
      key: mykey
    localdisk:
      type: local
  jobs:
    - name: "Photos to B2"
      source_provider: "localdisk"
      source_path: "D:/Photos"
      dest_provider: "b2"
      dest_path: "my-bucket/photos"
      command: copy
      extra_args: "--exclude *.tmp"
      enabled: true
`
	cfg, err := ParseConfig([]byte(yml))
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if cfg.Rclone.Flags != "--fast-list --transfers 8" {
		t.Errorf("flags: got %q", cfg.Rclone.Flags)
	}
	if _, ok := cfg.Rclone.Providers["b2"]; !ok {
		t.Error("b2 provider missing")
	}
	if len(cfg.Rclone.Jobs) != 1 {
		t.Errorf("jobs: got %d", len(cfg.Rclone.Jobs))
	}
	j := cfg.Rclone.Jobs[0]
	if j.Name != "Photos to B2" {
		t.Errorf("job name: got %q", j.Name)
	}
	if j.SourceProvider != "localdisk" {
		t.Errorf("source_provider: got %q", j.SourceProvider)
	}
	if j.SourcePath != "D:/Photos" {
		t.Errorf("source_path: got %q", j.SourcePath)
	}
	if j.DestProvider != "b2" {
		t.Errorf("dest_provider: got %q", j.DestProvider)
	}
	if j.DestPath != "my-bucket/photos" {
		t.Errorf("dest_path: got %q", j.DestPath)
	}
	// ID should be auto-assigned when absent
	if j.ID == "" {
		t.Error("expected auto-assigned ID")
	}
}

func TestParseConfigStrict_validWithProviderExtra(t *testing.T) {
	yml := `
rclone-web:
  flags: "--fast-list"
  providers:
    b2:
      type: b2
      account: myaccount
      key: mykey
      hard_delete: "true"
    s3:
      type: s3
      provider: AWS
      region: us-east-1
      access_key_id: AKIAEXAMPLE
      secret_access_key: secret
  jobs:
    - id: job-1
      name: "Photos to B2"
      source_path: "D:/Photos"
      dest_provider: "b2"
      dest_path: "my-bucket/photos"
      command: copy
  queues:
    - id: q-1
      name: "Nightly"
      job_ids:
        - job-1
      on_failure: stop
`
	cfg, err := ParseConfigStrict([]byte(yml))
	if err != nil {
		t.Fatalf("ParseConfigStrict unexpected error: %v", err)
	}
	b2, ok := cfg.Rclone.Providers["b2"]
	if !ok {
		t.Fatal("missing b2 provider")
	}
	if b2.Type != "b2" {
		t.Errorf("b2.Type = %q, want %q", b2.Type, "b2")
	}
	if b2.Extra["account"] != "myaccount" || b2.Extra["key"] != "mykey" || b2.Extra["hard_delete"] != "true" {
		t.Errorf("b2.Extra = %#v, want account/key/hard_delete preserved", b2.Extra)
	}
	s3, ok := cfg.Rclone.Providers["s3"]
	if !ok {
		t.Fatal("missing s3 provider")
	}
	if s3.Extra["region"] != "us-east-1" || s3.Extra["secret_access_key"] != "secret" {
		t.Errorf("s3.Extra = %#v, want inline provider keys preserved", s3.Extra)
	}
	if len(cfg.Rclone.Jobs) != 1 || cfg.Rclone.Jobs[0].ID != "job-1" {
		t.Errorf("jobs = %#v", cfg.Rclone.Jobs)
	}
	if len(cfg.Rclone.Queues) != 1 || cfg.Rclone.Queues[0].ID != "q-1" {
		t.Errorf("queues = %#v", cfg.Rclone.Queues)
	}
}

func TestParseConfigStrict_rejectsInvalidInputs(t *testing.T) {
	cases := []struct {
		name string
		yml  string
	}{
		{"empty", ""},
		{"whitespace only", "   \n\t\n  "},
		{"comment only", "# just a comment\n"},
		{"null", "null\n"},
		{"tilde null", "~\n"},
		{"scalar string", "hello world\n"},
		{"scalar number", "42\n"},
		{"sequence", "- one\n- two\n"},
		{"invalid syntax", "rclone-web:\n  jobs: [unclosed\n"},
		{"unknown top-level key", "unknown_root: true\n"},
		{"unknown section key", "rclone-web:\n  bogus_field: 123\n"},
		{"unknown job key", "rclone-web:\n  jobs:\n    - name: test\n      source_path: /tmp\n      unknown_job_field: true\n"},
		{"unknown queue key", "rclone-web:\n  queues:\n    - name: q\n      bad_field: 1\n"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			cfg, err := ParseConfigStrict([]byte(tc.yml))
			if err == nil {
				t.Errorf("ParseConfigStrict(%q) succeeded with %#v, want error", tc.yml, cfg)
			}
		})
	}
}

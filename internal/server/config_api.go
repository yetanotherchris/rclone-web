package server

import (
	"encoding/json"
	"net/http"

	"github.com/yetanotherchris/rclone-web/internal/config"
)

func (s *Server) handleGetConfigYAML(w http.ResponseWriter, r *http.Request) {
	s.mu.RLock()
	cfg := s.rcCfg
	s.mu.RUnlock()
	if cfg == nil {
		jsonErr(w, "locked", http.StatusUnauthorized)
		return
	}

	data, err := config.MarshalConfig(cfg)
	if err != nil {
		jsonErr(w, "marshal error: "+err.Error(), http.StatusInternalServerError)
		return
	}
	jsonOK(w, map[string]string{"yaml": string(data)})
}

func (s *Server) handlePutConfigYAML(w http.ResponseWriter, r *http.Request) {
	var body struct {
		YAML string `json:"yaml"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		jsonErr(w, "bad request", http.StatusBadRequest)
		return
	}

	newCfg, err := config.ParseConfigStrict([]byte(body.YAML))
	if err != nil {
		jsonErr(w, err.Error(), http.StatusBadRequest)
		return
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if s.rcCfg == nil {
		jsonErr(w, "locked", http.StatusUnauthorized)
		return
	}

	prev := s.rcCfg
	s.rcCfg = newCfg
	if err := s.saveConfig(); err != nil {
		s.rcCfg = prev
		jsonErr(w, "save error: "+err.Error(), http.StatusInternalServerError)
		return
	}
	jsonOK(w, map[string]bool{"ok": true})
}

func (s *Server) handleGetRcloneINI(w http.ResponseWriter, r *http.Request) {
	s.mu.RLock()
	cfg := s.rcCfg
	s.mu.RUnlock()
	if cfg == nil {
		jsonErr(w, "locked", http.StatusUnauthorized)
		return
	}

	ini := s.src.ToRcloneINI(cfg.Rclone.Providers)
	jsonOK(w, map[string]string{"ini": ini})
}

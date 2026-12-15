package remotes

import (
	"log"
	"sort"
	"strings"

	"github.com/yetanotherchris/rclone-web/internal/config"
	"github.com/yetanotherchris/rclone-web/internal/obscure"
)

// ToRcloneINI converts the provider map into standard rclone.conf INI format.
// Provider sections and extra keys within each section are sorted
// alphabetically for deterministic output. Password fields (per
// e.PasswordFields) with non-empty values are obscured using rclone's
// obscure format. Sections are separated by a single blank line; an empty
// provider map returns "".
func (e *EnvVarSource) ToRcloneINI(providers map[string]config.Provider) string {
	if len(providers) == 0 {
		return ""
	}

	names := make([]string, 0, len(providers))
	for name := range providers {
		names = append(names, name)
	}
	sort.Strings(names)

	var sb strings.Builder
	for i, name := range names {
		if i > 0 {
			sb.WriteByte('\n')
		}
		p := providers[name]
		sb.WriteByte('[')
		sb.WriteString(name)
		sb.WriteString("]\n")
		sb.WriteString("type = ")
		sb.WriteString(p.Type)
		sb.WriteByte('\n')

		if len(p.Extra) == 0 {
			continue
		}
		keys := make([]string, 0, len(p.Extra))
		for k := range p.Extra {
			keys = append(keys, k)
		}
		sort.Strings(keys)

		var pwFields map[string]bool
		if e != nil && e.PasswordFields != nil {
			pwFields = e.PasswordFields[p.Type]
		}

		for _, k := range keys {
			v := p.Extra[k]
			if v != "" && pwFields[k] {
				obs, err := obscure.Obscure(v)
				if err != nil {
					log.Printf("obscure field %s.%s: %v", name, k, err)
				} else {
					v = obs
				}
			}
			sb.WriteString(k)
			sb.WriteString(" = ")
			sb.WriteString(v)
			sb.WriteByte('\n')
		}
	}

	return sb.String()
}

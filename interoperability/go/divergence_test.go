// Package interop runs go-ucan, at the commit pinned in go.mod, against the vectors of this repository.
package interop

import (
	"encoding/base64"
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/ipfs/go-cid"
	_ "github.com/ucan-wg/go-did-it/crypto/all"
	_ "github.com/ucan-wg/go-did-it/verifiers/did-key"
	"github.com/ucan-wg/go-ucan/token/delegation"
	"github.com/ucan-wg/go-ucan/token/invocation"
)

type loader map[cid.Cid]*delegation.Token

func (l loader) GetDelegation(id cid.Cid) (*delegation.Token, error) {
	if token, ok := l[id]; ok {
		return token, nil
	}
	return nil, delegation.ErrDelegationNotFound
}

func decode(t *testing.T, text string) []byte {
	t.Helper()
	data, err := base64.StdEncoding.DecodeString(text)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func readJSON(t *testing.T, name string, target any) {
	t.Helper()
	data, err := os.ReadFile("../test-vectors/" + name)
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(data, target); err != nil {
		t.Fatal(err)
	}
}

func validate(t *testing.T, invocationText string, proofs []string) error {
	t.Helper()
	known := loader{}
	for _, proof := range proofs {
		token, id, err := delegation.FromSealed(decode(t, proof))
		if err != nil {
			return err
		}
		known[id] = token
	}
	token, _, err := invocation.FromSealed(decode(t, invocationText))
	if err != nil {
		return err
	}
	return token.ExecutionAllowed(known)
}

// expectation is either the string "accept" or {"rejectWith": "part of the error"}.
type expectation struct{ RejectWith string }

func (e *expectation) UnmarshalJSON(data []byte) error {
	if string(data) == `"accept"` {
		return nil
	}
	type plain expectation
	return json.Unmarshal(data, (*plain)(e))
}

func TestDivergenceCases(t *testing.T) {
	var file struct {
		Cases []struct {
			ID, Library, Invocation string
			Proofs                  []string
			Expected                expectation
		}
	}
	readJSON(t, "divergence.json", &file)
	ran := 0
	for _, c := range file.Cases {
		if c.Library != "go-ucan" {
			continue
		}
		ran++
		t.Run(c.ID, func(t *testing.T) {
			err := validate(t, c.Invocation, c.Proofs)
			switch want := c.Expected.RejectWith; {
			case want == "" && err != nil:
				t.Fatalf("expected acceptance, got: %v", err)
			case want != "" && err == nil:
				t.Fatalf("expected an error containing %q, but it was accepted", want)
			case want != "" && !strings.Contains(err.Error(), want):
				t.Fatalf("expected an error containing %q, got: %v", want, err)
			}
		})
	}
	if ran == 0 {
		t.Fatal("no case for go-ucan")
	}
}

// D6: every token in core.json has a 1.0.0 tag, which go-ucan does not read at this commit.
func TestReleasedTokensAreNotDecoded(t *testing.T) {
	var file struct {
		Vectors []struct{ ID, Invocation string }
	}
	readJSON(t, "core.json", &file)
	if len(file.Vectors) == 0 {
		t.Fatal("no vectors")
	}
	for _, v := range file.Vectors {
		if _, _, err := invocation.FromSealed(decode(t, v.Invocation)); err == nil {
			t.Errorf("%s was decoded. Update D6 and run these vectors in full", v.ID)
		}
	}
}

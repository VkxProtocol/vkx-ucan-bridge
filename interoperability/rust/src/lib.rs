//! Runs rs-ucan, at the commit pinned in Cargo.toml, against the vectors of this repository.
//! It covers decoding, the proof chain and policies. It does not test signatures or time limits.
#![cfg(test)]

use base64::{engine::general_purpose::STANDARD, Engine};
use ed25519_dalek::{Signature, SigningKey};
use ipld_core::ipld::Ipld;
use serde_json::Value;
use ucan::{
    delegation::{builder::DelegationBuilder, subject::DelegatedSubject, Delegation},
    did::{Ed25519Did, Ed25519Signer},
    envelope::Envelope,
    invocation::InvocationPayload,
};
use varsig::{
    codec::DagCborCodec,
    signature::{ecdsa::Es256, eddsa::Ed25519},
    verify::Verify,
    Varsig,
};

type Invocation = Envelope<Ed25519, InvocationPayload<Ed25519Did>, <Ed25519 as Verify>::Signature>;
type Es256Header = Varsig<Es256, DagCborCodec, Ipld>;

fn read(text: &str, list: &str) -> Vec<Value> {
    let mut file: Value = serde_json::from_str(text).unwrap();
    let items: Vec<Value> = serde_json::from_value(file[list].take()).unwrap();
    assert!(!items.is_empty());
    items
}

fn token(value: &Value) -> Vec<u8> {
    STANDARD.decode(value.as_str().unwrap()).unwrap()
}

fn validate(case: &Value) -> Result<(), String> {
    let proofs = case["proofs"]
        .as_array()
        .unwrap()
        .iter()
        .map(|proof| serde_ipld_dagcbor::from_slice(&token(proof)).map_err(|e| e.to_string()))
        .collect::<Result<Vec<Delegation<Ed25519Did>>, _>>()?;
    let invocation: Invocation =
        serde_ipld_dagcbor::from_slice(&token(&case["invocation"])).map_err(|e| e.to_string())?;
    invocation
        .1
        .payload
        .syntatic_checks(&proofs)
        .map_err(|e| e.to_string())
}

#[test]
fn divergence_cases() {
    let mut ran = 0;
    let mut failures = vec![];
    for case in read(include_str!("../../test-vectors/divergence.json"), "cases") {
        if case["library"] != "rs-ucan" {
            continue;
        }
        ran += 1;
        let result = validate(&case);
        let as_recorded = match case["expected"]["rejectWith"].as_str() {
            Some(part) => matches!(&result, Err(error) if error.contains(part)),
            None => case["expected"] == "accept" && result.is_ok(),
        };
        if !as_recorded {
            failures.push(format!("{}: {result:?}", case["id"]));
        }
    }
    assert!(ran > 0, "no case for rs-ucan");
    assert!(failures.is_empty(), "{failures:#?}");
}

/// D7: no invocation in core.json, which follows the 1.0.0 text, can be decoded.
#[test]
fn released_tokens_are_not_decoded() {
    for vector in read(include_str!("../../test-vectors/core.json"), "vectors") {
        let decoded: Result<Invocation, _> =
            serde_ipld_dagcbor::from_slice(&token(&vector["invocation"]));
        assert!(decoded.is_err(), "{} was decoded. Update D7", vector["id"]);
    }
}

/// D3: ES256 is written, and only read, as P-384 with SHA3-384.
#[test]
fn es256_header() {
    let written = serde_ipld_dagcbor::to_vec(&Es256Header::new(Es256::default(), DagCborCodec));
    let reads = |header: &[u8]| {
        let bytes = serde_ipld_dagcbor::to_vec(&Ipld::Bytes(header.to_vec())).unwrap();
        serde_ipld_dagcbor::from_slice::<Es256Header>(&bytes).is_ok()
    };
    let p384_sha3_384 = [0x34, 0x01, 0xec, 0x01, 0x81, 0x24, 0x15, 0x71];
    let p256_sha2_256 = [0x34, 0x01, 0xec, 0x01, 0x80, 0x24, 0x12, 0x71];
    assert_eq!(written.unwrap()[1..], p384_sha3_384);
    assert!(reads(&p384_sha3_384));
    assert!(!reads(&p256_sha2_256));
}

/// D7: the signature covers the payload alone, not the header and tag around it.
#[test]
fn signed_bytes() {
    let key = SigningKey::from_bytes(&[0x11; 32]);
    let did: Ed25519Did = key.verifying_key().into();
    let delegation: Delegation<Ed25519Did> = DelegationBuilder::new()
        .issuer(Ed25519Signer::from(key.clone()))
        .audience(did.clone())
        .subject(DelegatedSubject::Specific(did))
        .command_from_str("/pay")
        .unwrap()
        .try_build()
        .unwrap();
    let envelope: Ipld =
        serde_ipld_dagcbor::from_slice(&serde_ipld_dagcbor::to_vec(&delegation).unwrap()).unwrap();
    let Ipld::List(parts) = envelope else {
        panic!("not a list")
    };
    let [Ipld::Bytes(signature), Ipld::Map(body)] = parts.as_slice() else {
        panic!("not [signature, body]")
    };
    let signature = Signature::from_slice(signature).unwrap();
    let covers = |bytes: Vec<u8>| {
        key.verifying_key()
            .verify_strict(&bytes, &signature)
            .is_ok()
    };
    let payload = &body["ucan/dlg@1.0.0-rc.1"];
    assert!(covers(serde_ipld_dagcbor::to_vec(payload).unwrap()));
    assert!(!covers(serde_ipld_dagcbor::to_vec(body).unwrap()));
}

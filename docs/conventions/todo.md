# Convention debt

Places that don't follow the docs yet. Fix opportunistically and **delete the line when done**.

## Decisions needed

- [ ] **Android secret storage:** spike the Keystore + biometric plugin before building the account screen. Desktop uses the `keyring` crate (v1 API); Android needs `keyring-core` + an Android store.

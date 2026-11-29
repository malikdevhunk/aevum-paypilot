export PATH := $(HOME)/.foundry/bin:$(PATH)

.PHONY: test test-fork build web check

test:
	cd contracts && forge test --no-match-path 'test/fork/*'

test-fork:
	cd contracts && forge test --match-contract AevumForkTest --fork-url aevum

build:
	cd contracts && forge build
	node tools/check-shanghai.mjs contracts/out

web:
	cd web && npm test && npm run build

check: test build web

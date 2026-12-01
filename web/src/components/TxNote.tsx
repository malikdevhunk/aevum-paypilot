import { txUrl } from "../lib/chain";
import { txError } from "../lib/errors";

export function TxNote({ hash, error }: { hash?: `0x${string}`; error?: unknown }) {
  if (!hash && !error) return null;
  return (
    <div className="txnote" role="status">
      {error ? <p role="alert">{txError(error)}</p> : null}
      {hash ? (
        <a href={txUrl(hash)} target="_blank" rel="noreferrer">
          View transaction
        </a>
      ) : null}
    </div>
  );
}

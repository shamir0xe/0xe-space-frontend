import { EDITABLE_KEYS } from "./keys";

/** Shown when set_key gets no key or one it can't edit. */
const KeyUsage = ({ given }: { given?: string }) => (
  <div className="text-left">
    {given ? (
      <div className="text-red-400">Unknown key: {given}</div>
    ) : (
      <div>Usage: set_key &lt;key&gt;</div>
    )}
    <div className="mt-1">Editable keys:</div>
    <ul className="list-inside list-disc">
      {EDITABLE_KEYS.map(({ key, description }) => (
        <li key={key}>
          <strong>{key}</strong>: {description}
        </li>
      ))}
    </ul>
  </div>
);

export default KeyUsage;

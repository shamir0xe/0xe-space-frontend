import TypeSetterMediator from "@/mediators/TypeSetterMediator";
import contents from "./contents";
import Button from "@/components/Button";
import isLoggedIn from "@/actions/user/isLoggedIn";
import { EDITABLE_KEYS } from "@/commands/SetKeyCMD/keys";
import User from "@/models/user";

const ADMIN_COMMANDS: Array<{ name: string; run?: string; description: string }> = [
  { name: "keys", run: "keys", description: "Lists every stored key with its visibility, last update and a preview" },
  { name: "set_key <key>", description: "Opens an editor for one of the keys below; Enter saves" },
  { name: "post new", run: "post new", description: "Writes a new blog post" },
  { name: "post edit <id>", description: "Edits a post" },
  { name: "post delete <id>", description: "Deletes a post with its comments and ratings" },
];

/** Shown to admins only; the server refuses these commands for everyone else. */
const AdminHelp = () => (
  <div className="pt-5 text-left">
    <p className="pb-2">Admin commands:</p>
    <ul className="text-left">
      {ADMIN_COMMANDS.map((c) => (
        <li key={c.name}>
          <strong>
            {c.run ? (
              <Button onMouseDown={() => TypeSetterMediator.enter(c.run!)}>{c.name}</Button>
            ) : (
              <span className="px-5">{c.name}</span>
            )}
          </strong>
          : {c.description}
        </li>
      ))}
    </ul>
    <p className="indent-4 italic text-sm pt-2">Editable keys (tap to edit):</p>
    <ul className="list-inside list-disc">
      {EDITABLE_KEYS.map(({ key, description }) => (
        <li className="indent-8" key={key}>
          <p className="inline">
            <Button onMouseDown={() => TypeSetterMediator.enter(`set_key ${key}`)}>
              <strong>{key}</strong>
            </Button>{" "}
            {description}
          </p>
        </li>
      ))}
    </ul>
  </div>
);

const HelpCMD = (user: User, ...args: string[]): JSX.Element => {
  console.log(args);
  const commandList = () => {
    return contents.commands.map((command, index) => {
      return (
        <li key={`command${index}}`}>
          <strong>
            <Button onMouseDown={() => TypeSetterMediator.enter(command.name)}>
              {command.name}
            </Button>
          </strong>
          : {command.description}
          {command.options ? (
            <div className="pb-5">
              <p className="indent-4 italic text-sm">Available Options:</p>
              <ul className="list-inside list-disc">
                {Object.entries(command.options).map(([key, value]) => (
                  <li className="indent-8" key={`cmd${index}-opt${key}`}>
                    <p className="inline">
                      <strong>{key}:</strong> {value}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div />
          )}
        </li>
      );
    });
  };
  return (
    <div className="relative px-4">
      <h1 className="text-left font-extrabold font-xl">
        Welcome to <span className="italic">0xe's Space</span>
      </h1>
      <p className="indent-0 text-justify">{contents.txts.body}</p>
      <p className="pb-5">{contents.txts.commandTitle}</p>
      <ul className="text-left">{commandList()}</ul>
      {isLoggedIn(user) && user.is_admin && <AdminHelp />}
    </div>
  );
};

export default HelpCMD;

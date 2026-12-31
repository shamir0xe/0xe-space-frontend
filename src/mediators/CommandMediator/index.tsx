import commandParser from "./commandParser";
import ResponseTypes from "./responses";
import HelpCMD from "@/commands/HelpCMD";
import CommandNotFound from "@/commands/CommandNotFound";
import CommandTypes from "@/commands/types";
import LoginCMD from "@/commands/LoginCMD";
import LogoutCMD from "@/commands/LogoutCMD";
import WhoAmICMD from "@/commands/WhoAmICMD";
import User from "@/models/user";
import SetKeyCMD from "@/commands/SetKeyCMD";
import RegisterCMD from "@/commands/RegisterCMD";
import ConfirmCodeCMD from "@/commands/ConfirmCodeCMD";
import ResendCodeCMD from "@/commands/ResendCodeCMD";
import ForgotPasswordCMD from "@/commands/ForgotPasswordCMD";
import ResetPasswordCMD from "@/commands/ResetPasswordCMD";
import { Chat } from "@/helpers/chat/Chat";
import AboutMeCMD from "@/commands/AboutMeCMD";
import LeetcodeCMD from "@/commands/LeetcodeCMD";
import TopcoderCMD from "@/commands/TopcoderCMD";
import SocialsCMD from "@/commands/SocialsCMD";
import TwitterCMD from "@/commands/TwitterCMD";
import YoutubeCMD from "@/commands/YoutubeCMD";
import GithubCMD from "@/commands/GithubCMD";
import CodeforcesCMD from "@/commands/CodeforcesCMD";
import { NavigateFunction } from "react-router-dom";
import PostCMD from "@/commands/PostCMD";
import CvCMD from "@/commands/CvCMD";
import KeysCMD from "@/commands/KeysCMD";
import LobbyCMD from "@/commands/LobbyCMD";
import AiCMD from "@/commands/AiCMD";
import TranslateCMD from "@/commands/TranslateCMD";
import FlashCardCMD from "@/commands/FlashCardCMD";

type UserPropertyType = {
  getUser: () => User;
  setUser: (user: User) => void;
};
type CursorPropertyType = {
  getFocus: () => boolean;
  setFocus: (focus: boolean) => void;
};
const CommandMediator = (
  command: string,
  navigate: NavigateFunction,
  userProperty: UserPropertyType,
  cursorProperty: CursorPropertyType,
  secretRef: React.MutableRefObject<boolean>
): [string, JSX.Element, Chat | null] => {
  const [cmd, args] = commandParser(command);
  const { getUser, setUser } = userProperty;
  const { setFocus } = cursorProperty;
  if (cmd === "") return [cmd, ResponseTypes.BLANK(), null];
  let output = CommandNotFound(...args);
  let interactiveChat: Chat | null = null;
  switch (cmd as CommandTypes) {
    case CommandTypes.RELOAD:
      location.reload();
      break;
    case CommandTypes.CV:
      output = <CvCMD subCommand={args[0] ?? null} />;
      break;
    case CommandTypes.POST:
      [output, interactiveChat] = PostCMD(setFocus, ...args);
      break;
    case CommandTypes.BLOG:
      navigate("/blog");
      break;
    case CommandTypes.SOCIALS:
      output = <SocialsCMD />;
      break;
    case CommandTypes.LEETCODE:
      output = <LeetcodeCMD />;
      break;
    case CommandTypes.TOPCODER:
      output = <TopcoderCMD />;
      break;
    case CommandTypes.CODEFORCES:
      output = <CodeforcesCMD />;
      break;
    case CommandTypes.GITHUB:
      output = <GithubCMD />;
      break;
    case CommandTypes.YOUTUBE:
      output = <YoutubeCMD />;
      break;
    case CommandTypes.TWITTER:
      output = <TwitterCMD />;
      break;
    case CommandTypes.ABOUT_ME:
      output = <AboutMeCMD />;
      break;
    case CommandTypes.SET_KEY:
      [output, interactiveChat] = SetKeyCMD(setFocus, ...args);
      break;
    case CommandTypes.LOBBY:
      [output, interactiveChat] = LobbyCMD(navigate, ...args);
      break;
    case CommandTypes.AI:
      output = AiCMD(...args);
      break;
    case CommandTypes.TRANSLATE:
      output = TranslateCMD(...args);
      break;
    case CommandTypes.FLASH_CARD:
      [output, interactiveChat] = FlashCardCMD(...args);
      break;
    case CommandTypes.KEYS:
      output = <KeysCMD />;
      break;
    case CommandTypes.REGISTER:
      [output, interactiveChat] = RegisterCMD(secretRef);
      break;
    case CommandTypes.CONFIRM_CODE:
      [output, interactiveChat] = ConfirmCodeCMD(setUser, ...args);
      break;
    case CommandTypes.RESEND_CODE:
      [output, interactiveChat] = ResendCodeCMD();
      break;
    case CommandTypes.FORGOT_PASSWORD:
      [output, interactiveChat] = ForgotPasswordCMD();
      break;
    case CommandTypes.RESET_PASSWORD:
      [output, interactiveChat] = ResetPasswordCMD(secretRef);
      break;
    case CommandTypes.LOGIN:
      [output, interactiveChat] = LoginCMD(setUser, secretRef, ...args);
      break;
    case CommandTypes.LOGOUT:
      output = LogoutCMD(setUser);
      break;
    case CommandTypes.WHOAMI:
      output = WhoAmICMD(getUser(), ...args);
      break;
    case CommandTypes.HELP:
    case CommandTypes.LS:
      output = HelpCMD(getUser(), ...args);
      break;
    case CommandTypes.CLEAR:
      output = ResponseTypes.CLEAR();
      break;
    default:
  }
  return [cmd, output, interactiveChat];
};

export default CommandMediator;

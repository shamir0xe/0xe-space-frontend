import { useLocation, useNavigate } from "react-router-dom";
import Header from "@/components/Header";
import NavLinks from "@/components/Header/NavLinks";
import Button from "@/components/Button";
import { useAuth } from "@/components/AuthContext";

/** Any path the app doesn't know, answered the way a shell would. */
const NotFound = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  return (
    <div className="relative bg-[--background-color] min-h-dvh mx-auto max-w-4xl text-[--code-color]">
      <Header className="flex items-center w-full justify-between text-white" bgColor="bg-gray-500">
        <div className="flex-initial min-h-12 table z-20">
          <p className="table-cell align-middle text-left">
            <strong>&lt;404&gt;</strong>
          </p>
        </div>
        <NavLinks />
      </Header>
      <section className="mx-auto w-full px-3 sm:px-0 sm:w-11/12 my-12 font-[family-name:var(--code-font)] text-left">
        <p className="indent-0 break-all">
          <span className="text-gray-400">@{user.username} &gt;</span> cd {pathname}
        </p>
        <p className="indent-0 break-all text-red-400">cd: no such file or directory: {pathname}</p>
        <p className="indent-0 pt-6 text-gray-400">This page doesn't exist. Where to?</p>
        <div className="pt-3 flex flex-wrap gap-2">
          <Button onMouseDown={() => navigate("/")}>Terminal</Button>
          <Button onMouseDown={() => navigate("/blog")}>Blog</Button>
          <Button onMouseDown={() => navigate("/lobby")}>Lobby</Button>
        </div>
      </section>
    </div>
  );
};

export default NotFound;

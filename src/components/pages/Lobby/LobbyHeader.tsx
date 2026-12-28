import Header from "@/components/Header";
import NavLinks from "@/components/Header/NavLinks";

const LobbyHeader = () => (
  <Header className="flex items-center w-full justify-between text-white" bgColor="bg-pink-500">
    <div className="flex-initial min-h-12 table z-20">
      <p className="table-cell align-middle text-left">
        <strong>&lt;Lobby&gt;</strong>
      </p>
    </div>
    <NavLinks current="lobby" />
  </Header>
);

export default LobbyHeader;

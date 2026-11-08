import { PRODUCT_NAME } from "@emailcapain/domain";
import { GraffitiEmblem } from "../brand/GraffitiEmblem";

export function LandingPage() {
  return (
    <header className="top">
      <GraffitiEmblem />
      <h1>{PRODUCT_NAME}</h1>
    </header>
  );
}

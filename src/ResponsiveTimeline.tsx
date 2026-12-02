import { useEffect, useState } from "react";
import { Timeline as DesktopTimeline } from "./CareerTimeline";
import MobileTimeline from "./MobileTimeline";
import type { Career, Entry } from "./domain";
function useMobile() {
  const [mobile, setMobile] = useState(
    () =>
      typeof window !== "undefined" &&
      !!window.matchMedia?.("(max-width: 700px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 700px)");
    if (!media) return;
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return mobile;
}
export function TimelineHeading() {
  return <>{useMobile() ? "경력 타임라인" : "커리어 흐름"}</>;
}
export function Timeline(props: {
  career: Career;
  onSelect?: (entry: Entry) => void;
  print?: boolean;
}) {
  const mobile = useMobile();
  return mobile && !props.print ? (
    <MobileTimeline career={props.career} />
  ) : (
    <DesktopTimeline {...props} />
  );
}

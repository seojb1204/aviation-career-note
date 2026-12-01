import { useEffect, useState } from "react";
import QRCode from "qrcode";
export const SITE_URL = "https://career-note.freeddns.org/";
export default function SiteSettings() {
  const [image, setImage] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    QRCode.toDataURL(SITE_URL, {
      width: 1024,
      margin: 4,
      errorCorrectionLevel: "M",
    })
      .then(setImage)
      .catch(() => setError("QR 코드를 만들지 못했습니다. 다시 열어 주세요."));
  }, []);
  return (
    <section className="panel site-settings">
      <h2>사이트 공유</h2>
      <a href={SITE_URL}>{SITE_URL}</a>
      {image && (
        <>
          <img
            src={image}
            alt="커리어노트 접속 QR 코드"
            width="256"
            height="256"
          />
          <a
            className="button primary"
            href={image}
            download="커리어노트-접속QR.png"
          >
            QR 이미지 다운로드 (PNG)
          </a>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

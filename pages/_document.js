import { Html, Head, Main, NextScript } from "next/document";

// aplica o tema claro antes da página aparecer, para não piscar; o padrão é
// o escuro
const TEMA = `try{if(localStorage.getItem("tema")==="light"){document.documentElement.dataset.theme="light"}}catch(e){}`;

export default function Document() {
  return (
    <Html lang="pt-BR">
      <Head />
      <body>
        <script dangerouslySetInnerHTML={{ __html: TEMA }} />
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}

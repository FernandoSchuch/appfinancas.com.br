import "../styles/globals.css";
import Layout from "componentes/Layout.js";

export default function App({ Component, pageProps }) {
  return (
    <Layout>
      <Component {...pageProps} />
    </Layout>
  );
}

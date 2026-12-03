import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <main className="page">
      <h1>Page not found</h1>
      <p className="page-head__lead">
        There's nothing here. Go back to the <Link to="/">home page</Link>.
      </p>
    </main>
  );
}

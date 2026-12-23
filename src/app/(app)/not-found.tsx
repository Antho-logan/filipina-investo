import Link from "next/link";
import { Tarsi } from "@/components/tarsi";

export default function NotFound() {
  return (
    <section className="empty">
      <Tarsi mood="oops" size={170} />
      <h1>Tarsi looked everywhere</h1>
      <p>This page is not here. Maybe it was deleted.</p>
      <Link className="button" href="/home">
        Go home
      </Link>
    </section>
  );
}

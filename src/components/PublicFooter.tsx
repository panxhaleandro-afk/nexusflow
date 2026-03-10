import { Link } from "react-router-dom";
import nexusflowLogo from "@/assets/nexusflow-logo.png";

export default function PublicFooter() {
  return (
    <footer className="border-t bg-card py-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 sm:flex-row">
        <Link to="/" className="flex items-center gap-2">
          <img src={nexusflowLogo} alt="NexusFlow" className="h-7 w-7 rounded object-contain" />
          <span className="text-sm font-semibold text-foreground">NexusFlow</span>
        </Link>
        <div className="flex flex-wrap gap-5 text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground">Accueil</Link>
          <Link to="/about" className="hover:text-foreground">À propos</Link>
          <Link to="/pricing" className="hover:text-foreground">Tarifs</Link>
          <Link to="/contact" className="hover:text-foreground">Contact</Link>
          <Link to="/login" className="hover:text-foreground">Connexion</Link>
        </div>
        <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} NexusFlow</p>
      </div>
    </footer>
  );
}

import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import nexusflowLogo from "@/assets/nexusflow-logo.png";

export default function PublicNavbar() {
  return (
    <header className="sticky top-0 z-50 border-b bg-card/80 backdrop-blur-md">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <Link to="/" className="flex items-center gap-2">
          <img src={nexusflowLogo} alt="NexusFlow" className="h-10 w-10 rounded-lg object-contain" />
          <span className="text-xl font-bold text-foreground">NexusFlow</span>
        </Link>
        <div className="hidden items-center gap-6 md:flex">
          <Link to="/#features" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
            Fonctionnalités
          </Link>
          <Link to="/about" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
            À propos
          </Link>
          <Link to="/pricing" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
            Tarifs
          </Link>
          <Link to="/contact" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
            Contact
          </Link>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/login">Connexion</Link>
          </Button>
          <Button size="sm" asChild>
            <Link to="/signup">Essai gratuit</Link>
          </Button>
        </div>
      </nav>
    </header>
  );
}

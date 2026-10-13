import { Link } from "@tanstack/react-router";
import { BookOpen, LogOut, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/session";

export function AppHeader({ isAdmin }: { isAdmin?: boolean }) {
  return (
    <header className="sticky top-0 z-10 border-b bg-card/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/biblioteca" className="flex items-center gap-2 font-serif text-xl font-bold text-primary">
          <BookOpen className="h-5 w-5" /> Estante
        </Link>
        <div className="flex gap-2">
          {isAdmin && (
            <Button asChild variant="outline" size="sm">
              <Link to="/admin"><Shield className="h-4 w-4" /> Admin</Link>
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={signOut}><LogOut className="h-4 w-4" /></Button>
        </div>
      </div>
    </header>
  );
}

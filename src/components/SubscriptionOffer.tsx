import { ArrowRight, BookOpen, Check, CreditCard, LockKeyhole, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatOfferAmount, subscriptionOffer, subscriptionOfferTotalCents } from "@/lib/subscription-offer";

export function SubscriptionOffer() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="lg" variant="secondary" className="mt-8 h-auto min-h-11 max-w-full whitespace-normal py-3 text-left">
          Faça parte dessa comunidade <ArrowRight className="h-4 w-4 shrink-0" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-md">
        <DialogHeader>
          <div className="mb-2 flex items-center gap-2 text-primary">
            <BookOpen className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase">Acervo Play · {subscriptionOffer.advertisedDiscountPercent}% OFF</span>
          </div>
          <DialogTitle className="font-serif text-2xl leading-tight">Um ano de novas histórias</DialogTitle>
          <DialogDescription>Faça parte da comunidade Acervo Play.</DialogDescription>
        </DialogHeader>
        <div className="border-y py-5">
          <p className="text-sm text-muted-foreground">De <s>{formatOfferAmount(subscriptionOffer.referenceMonthlyAmountCents)}/mês</s> por</p>
          <p className="mt-1 text-4xl font-semibold text-primary">{formatOfferAmount(subscriptionOffer.monthlyAmountCents)}<span className="ml-1 text-base font-normal text-muted-foreground">/mês</span></p>
          <p className="mt-2 text-sm text-muted-foreground">{subscriptionOffer.durationMonths} cobranças mensais · {formatOfferAmount(subscriptionOfferTotalCents())} no período.</p>
        </div>
        <ul className="space-y-3 text-sm">
          <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-primary" />Um ano de acesso ao acervo digital</li>
          <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-primary" />Titular e até {subscriptionOffer.familyProfiles} perfis familiares</li>
          <li className="flex items-center gap-2"><CreditCard className="h-4 w-4 shrink-0 text-primary" />Cartão de crédito recorrente</li>
          <li className="flex items-center gap-2"><QrCode className="h-4 w-4 shrink-0 text-primary" />Pix Automático com autorização única</li>
        </ul>
        <p className="text-sm leading-relaxed text-muted-foreground">Compromisso de 12 meses. Após o primeiro ano, renovação automática por {formatOfferAmount(subscriptionOffer.renewalMonthlyAmountCents)}/mês. Cancelamentos sujeitos a análise, sem limitar seus direitos legais.</p>
        <p className="text-sm text-muted-foreground">Após a confirmação do pagamento, você poderá cadastrar seu nome, e-mail e senha de acesso.</p>
        <div className="border-t pt-4">
          <Button className="w-full" disabled><LockKeyhole className="h-4 w-4" />Assinaturas em breve</Button>
          <p role="status" className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">O pagamento ainda não está disponível. Nenhuma cobrança ou cadastro é realizado nesta página.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
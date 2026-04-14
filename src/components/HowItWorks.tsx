import { Search, CreditCard, PackageCheck } from "lucide-react";

const steps = [
  {
    icon: Search,
    title: "Trova",
    description: "Esplora gli oggetti disponibili nella tua zona.",
  },
  {
    icon: CreditCard,
    title: "Reclama",
    description: "Paga un gettone da €0,99 e l'oggetto è tuo.",
  },
  {
    icon: PackageCheck,
    title: "Ritira",
    description: "Il proprietario conferma entro 3 giorni e tu lo ritiri.",
  },
];

const HowItWorks = () => {
  return (
    <section className="py-12 sm:py-16 px-4 bg-secondary">
      <div className="max-w-6xl mx-auto">
        <h3 className="text-2xl sm:text-3xl font-bold text-foreground text-center mb-10">
          Come funziona
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
          {steps.map((step, i) => (
            <div key={i} className="text-center">
              <div className="w-14 h-14 rounded-full bg-accent flex items-center justify-center mx-auto mb-4">
                <step.icon className="w-6 h-6 text-primary" />
              </div>
              <h4 className="text-lg font-semibold text-foreground mb-2">{step.title}</h4>
              <p className="text-muted-foreground">{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HowItWorks;

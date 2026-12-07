import { Nav } from "@/components/Nav";
import { Hero } from "@/components/Hero";
import { Intro } from "@/components/Intro";
import { Featured } from "@/components/Featured";
import { MenuSection } from "@/components/MenuSection";
import { Catering } from "@/components/Catering";
import { Gallery } from "@/components/Gallery";
import { Visit } from "@/components/Visit";
import { Reserve } from "@/components/Reserve";
import { Contact } from "@/components/Contact";
import { Footer } from "@/components/Footer";
import { site } from "@/data/site";
import { getPublicMenu } from "@/lib/menu-store";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": ["Restaurant", "LocalBusiness"],
  "@id": `${site.domain}/#restaurant`,
  name: site.name,
  alternateName: [site.kitchenBrand, site.googleReviewLabel],
  description:
    "Andhra kitchen and bar at Changi Business Park. Tiffins, chaat, snacks, catering, and drinks.",
  url: site.domain,
  image: `${site.domain}/images/hero-food.jpg`,
  telephone: `+65${site.primaryPhone.phone}`,
  email: site.email,
  address: {
    "@type": "PostalAddress",
    streetAddress: `${site.address.line1}, ${site.address.line2}`,
    addressLocality: "Singapore",
    postalCode: "486017",
    addressCountry: "SG",
  },
  geo: {
    "@type": "GeoCoordinates",
    // Approximate Changi Business Park — refine with exact pin when confirmed
    latitude: 1.3348,
    longitude: 103.9653,
  },
  servesCuisine: ["South Indian", "Andhra", "Indian"],
  priceRange: "$$",
  acceptsReservations: true,
  sameAs: [site.mapsUrl],
};

export const instant = false;

export default async function Home() {
  const menu = await getPublicMenu();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Nav />
      <main className="flex-1">
        <Hero />
        <Intro />
        <Featured dishes={menu.featured} />
        <MenuSection categories={menu.categories} />
        <Catering packages={menu.catering} />
        <Gallery />
        <Visit />
        <Reserve />
        <Contact />
      </main>
      <Footer />
    </>
  );
}

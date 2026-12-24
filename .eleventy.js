const fs = require("node:fs/promises");
const path = require("node:path");
const postcss = require("postcss");
const tailwindcss = require("tailwindcss");

const site = require("./src/_data/site.json");

const absoluteUrl = (value) => new URL(value, site.url).href;

// Una fecha "AAAA-MM-DD" es un día de calendario, no un instante: se compara
// contra el día actual en México y se formatea en UTC para que no se recorra.
const todayInMexico = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());

module.exports = function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy({ "src/images": "images" });
  eleventyConfig.addPassthroughCopy({ "src/css": "css" });
  eleventyConfig.addPassthroughCopy({ "src/images/favicon.ico": "favicon.ico" });

  // Cambia en cada build para que el navegador no use un CSS viejo en caché.
  eleventyConfig.addGlobalData("buildId", () => Date.now().toString(36));

  eleventyConfig.on("eleventy.after", async ({ dir }) => {
    const input = "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n";
    const result = await postcss([
      tailwindcss(path.join(__dirname, "tailwind.config.js")),
    ]).process(input, { from: undefined });
    const file = path.join(dir.output, "css", "tailwind.css");
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, result.css);
  });

  eleventyConfig.addFilter("findBySlug", (arr, slug) => {
    if (!Array.isArray(arr)) return null;
    return arr.find((item) => item.slug === slug);
  });

  eleventyConfig.addFilter("byAuthor", (books, authorSlug) =>
    (books || []).filter((book) => book.authorSlug === authorSlug)
  );

  eleventyConfig.addFilter("upcomingEvents", (events) =>
    (events || [])
      .filter((event) => event.date >= todayInMexico())
      .sort((a, b) => a.date.localeCompare(b.date))
  );

  eleventyConfig.addFilter("pastEvents", (events) =>
    (events || [])
      .filter((event) => event.date < todayInMexico())
      .sort((a, b) => b.date.localeCompare(a.date))
  );

  eleventyConfig.addFilter("formatDate", (value) => {
    if (!value) return "";
    const date = new Date(value);
    if (isNaN(date)) return value;
    return new Intl.DateTimeFormat("es-MX", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  });

  eleventyConfig.addFilter("absoluteUrl", absoluteUrl);

  // Datos estructurados (schema.org)
  const publisher = {
    "@type": "Organization",
    "@id": absoluteUrl("/#editorial"),
    name: site.title,
    url: absoluteUrl("/"),
  };

  eleventyConfig.addFilter("organizationSchema", () => ({
    "@context": "https://schema.org",
    ...publisher,
    logo: absoluteUrl("/images/logo.png"),
    description: site.description,
    email: site.email,
    sameAs: [site.instagram],
  }));

  eleventyConfig.addFilter("bookSchema", (book) => {
    const url = absoluteUrl(`/catalogo/${book.slug}/`);
    const schema = {
      "@context": "https://schema.org",
      "@type": "Book",
      "@id": `${url}#libro`,
      name: book.title,
      url,
      image: absoluteUrl(book.cover),
      description: book.metaDescription,
      author: {
        "@type": "Person",
        name: book.author,
        url: absoluteUrl(`/autores/${book.authorSlug}/`),
      },
      publisher,
      isbn: book.isbn.replace(/-/g, ""),
      numberOfPages: Number(book.pages),
      datePublished: book.year,
      inLanguage: "es",
      bookFormat: "https://schema.org/Paperback",
    };
    if (book.forSale) {
      schema.offers = {
        "@type": "Offer",
        url,
        price: book.price.replace(/[^\d.]/g, ""),
        priceCurrency: "MXN",
        availability: "https://schema.org/InStock",
        seller: { "@id": publisher["@id"] },
      };
    }
    return schema;
  });

  eleventyConfig.addFilter("authorSchema", (author) => ({
    "@context": "https://schema.org",
    "@type": "Person",
    name: author.name,
    url: absoluteUrl(`/autores/${author.slug}/`),
    description: author.metaDescription,
  }));

  // Escapa "<" para que ningún texto pueda cerrar la etiqueta <script>.
  eleventyConfig.addFilter("toJsonLd", (data) =>
    JSON.stringify(data).replace(/</g, "\\u003c")
  );

  return {
    dir: {
      input: "src",
      includes: "_includes",
      data: "_data",
      output: "_site",
    },
    templateFormats: ["njk", "md", "html"],
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
  };
};

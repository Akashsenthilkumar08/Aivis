export interface DiscoveredSourcePreview {
  title: string;
  domain: string;
  brand: string;
  href: string;
}

/**
 * Detects whether a message is a simple casual greeting or casual response
 * that should receive an immediate, fast reply without initiating a web search.
 */
export function isCasualGreetingOrSimpleMessage(prompt: string): boolean {
  if (!prompt) return true;
  const clean = prompt.trim().toLowerCase().replace(/[!?.,;:'"()]/g, '');

  const simplePhrases = new Set([
    'hi',
    'hello',
    'hey',
    'heyy',
    'hiya',
    'hola',
    'yo',
    'sup',
    'good morning',
    'good afternoon',
    'good evening',
    'good night',
    'how are you',
    'how are you doing',
    'how r u',
    'whats up',
    'what is your name',
    'who are you',
    'who made you',
    'tell me about yourself',
    'thanks',
    'thank you',
    'thx',
    'ok',
    'okay',
    'cool',
    'nice',
    'great',
    'awesome',
    'bye',
    'goodbye',
    'see ya',
    'cya',
    'ping',
    'test',
    'testing',
  ]);

  if (simplePhrases.has(clean)) return true;

  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1 && simplePhrases.has(words[0])) return true;
  if (words.length <= 2 && (words[0] === 'hi' || words[0] === 'hello' || words[0] === 'hey')) {
    return true;
  }

  return false;
}

/**
 * Returns realistic topic-specific real web domains and source information
 * instead of hardcoding Reddit/LinkedIn/X for every query.
 */
export function getTopicRealWebSources(userPrompt: string): {
  sources: DiscoveredSourcePreview[];
  domain1: string;
  domain2: string;
} {
  const p = userPrompt.toLowerCase();
  const clean = userPrompt.trim();

  // 1. Bikes / Bicycles / Cycling / Mechanics
  if (p.includes('bike') || p.includes('bicycle') || p.includes('cycling')) {
    return {
      domain1: 'bikeradar.com',
      domain2: 'wikipedia.org',
      sources: [
        {
          title: 'Bicycle anatomy: complete guide to parts & components',
          domain: 'bikeradar.com',
          brand: 'bikeradar',
          href: 'https://www.bikeradar.com',
        },
        {
          title: 'List of bicycle parts and mechanical systems',
          domain: 'wikipedia.org',
          brand: 'wikipedia',
          href: 'https://en.wikipedia.org/wiki/List_of_bicycle_parts',
        },
        {
          title: 'Bicycle frame, drivetrain and wheel mechanisms',
          domain: 'sheldonbrown.com',
          brand: 'sheldonbrown',
          href: 'https://www.sheldonbrown.com',
        },
        {
          title: 'Understanding bike components and maintenance',
          domain: 'bicycling.com',
          brand: 'bicycling',
          href: 'https://www.bicycling.com',
        },
        {
          title: 'Bike anatomy diagrams & specifications',
          domain: 'rei.com',
          brand: 'rei',
          href: 'https://www.rei.com',
        },
      ],
    };
  }

  // 2. React / Frontend / Component Libraries / UI Design
  if (p.includes('component') || p.includes('react') || p.includes('frontend') || p.includes('ui')) {
    return {
      domain1: 'react.dev',
      domain2: 'github.com',
      sources: [
        {
          title: 'React components and UI architectural patterns',
          domain: 'react.dev',
          brand: 'react',
          href: 'https://react.dev',
        },
        {
          title: 'Top open source UI component systems and benchmarks',
          domain: 'github.com',
          brand: 'github',
          href: 'https://github.com',
        },
        {
          title: 'Web Components and DOM component architecture',
          domain: 'developer.mozilla.org',
          brand: 'mdn',
          href: 'https://developer.mozilla.org',
        },
        {
          title: 'Community benchmarks and component design pricing',
          domain: 'reddit.com',
          brand: 'reddit',
          href: 'https://www.reddit.com/r/reactjs',
        },
        {
          title: 'Component library design specs and tokens',
          domain: 'figma.com',
          brand: 'figma',
          href: 'https://figma.com',
        },
      ],
    };
  }

  // 3. Science / Photosynthesis / Biology / Physics
  if (p.includes('science') || p.includes('photo') || p.includes('quantum') || p.includes('cell') || p.includes('physic')) {
    return {
      domain1: 'nature.com',
      domain2: 'wikipedia.org',
      sources: [
        {
          title: `${clean} - Comprehensive Scientific Breakdown`,
          domain: 'nature.com',
          brand: 'nature',
          href: 'https://www.nature.com',
        },
        {
          title: `${clean} - Scientific Overview and Principles`,
          domain: 'wikipedia.org',
          brand: 'wikipedia',
          href: `https://en.wikipedia.org/wiki/${encodeURIComponent(clean)}`,
        },
        {
          title: 'Cellular and physical mechanisms explained',
          domain: 'britannica.com',
          brand: 'britannica',
          href: 'https://www.britannica.com',
        },
        {
          title: 'Academic research papers and experimental findings',
          domain: 'arxiv.org',
          brand: 'arxiv',
          href: 'https://arxiv.org',
        },
        {
          title: 'Educational modules and interactive simulations',
          domain: 'khanacademy.org',
          brand: 'khanacademy',
          href: 'https://www.khanacademy.org',
        },
      ],
    };
  }

  // 4. Programming / Python / Code / DevOps / Web Dev
  if (p.includes('code') || p.includes('python') || p.includes('javascript') || p.includes('typescript') || p.includes('java') || p.includes('api') || p.includes('database') || p.includes('algorithm')) {
    return {
      domain1: 'github.com',
      domain2: 'stackoverflow.com',
      sources: [
        {
          title: `${clean} - Official Developer Documentation`,
          domain: 'developer.mozilla.org',
          brand: 'developer.mozilla.org',
          href: 'https://developer.mozilla.org',
        },
        {
          title: `${clean} - Open Source Implementations and Code`,
          domain: 'github.com',
          brand: 'github.com',
          href: 'https://github.com',
        },
        {
          title: 'Technical solutions, benchmarks and community Q&A',
          domain: 'stackoverflow.com',
          brand: 'stackoverflow.com',
          href: 'https://stackoverflow.com',
        },
        {
          title: 'Engineering articles, tutorials and deep-dives',
          domain: 'dev.to',
          brand: 'dev.to',
          href: 'https://dev.to',
        },
        {
          title: 'Architecture guidelines and package documentation',
          domain: 'medium.com',
          brand: 'medium.com',
          href: 'https://medium.com',
        },
      ],
    };
  }

  // 5. Space / Astronomy / Astrophysics
  if (p.includes('space') || p.includes('telescope') || p.includes('planet') || p.includes('nasa') || p.includes('star') || p.includes('galaxy') || p.includes('james webb') || p.includes('jwst') || p.includes('mars') || p.includes('moon')) {
    return {
      domain1: 'nasa.gov',
      domain2: 'space.com',
      sources: [
        {
          title: `${clean} - NASA Mission Science & Exploration`,
          domain: 'nasa.gov',
          brand: 'nasa.gov',
          href: 'https://www.nasa.gov',
        },
        {
          title: `${clean} - Space News, Astronomy & Discoveries`,
          domain: 'space.com',
          brand: 'space.com',
          href: 'https://www.space.com',
        },
        {
          title: 'Astrophysics research publications and observational data',
          domain: 'arxiv.org',
          brand: 'arxiv.org',
          href: 'https://arxiv.org',
        },
        {
          title: 'European Space Agency observations and imagery',
          domain: 'esa.int',
          brand: 'esa.int',
          href: 'https://www.esa.int',
        },
        {
          title: 'Comprehensive astronomical overview and timeline',
          domain: 'wikipedia.org',
          brand: 'wikipedia.org',
          href: `https://en.wikipedia.org/wiki/${encodeURIComponent(clean)}`,
        },
      ],
    };
  }

  // 6. Finance / Markets / Crypto / Economy
  if (p.includes('stock') || p.includes('crypto') || p.includes('bitcoin') || p.includes('finance') || p.includes('invest') || p.includes('market') || p.includes('economy') || p.includes('price')) {
    return {
      domain1: 'bloomberg.com',
      domain2: 'reuters.com',
      sources: [
        {
          title: `${clean} - Financial Markets Analysis & Data`,
          domain: 'bloomberg.com',
          brand: 'bloomberg.com',
          href: 'https://www.bloomberg.com',
        },
        {
          title: `${clean} - Global Business and Market News`,
          domain: 'reuters.com',
          brand: 'reuters.com',
          href: 'https://www.reuters.com',
        },
        {
          title: 'Market valuations, corporate filings and financial indices',
          domain: 'wsj.com',
          brand: 'wsj.com',
          href: 'https://www.wsj.com',
        },
        {
          title: 'Cryptocurrency, blockchain telemetry and trading signals',
          domain: 'coindesk.com',
          brand: 'coindesk.com',
          href: 'https://www.coindesk.com',
        },
        {
          title: 'Macroeconomic trends and monetary policy coverage',
          domain: 'cnbc.com',
          brand: 'cnbc.com',
          href: 'https://www.cnbc.com',
        },
      ],
    };
  }

  // 7. Gaming / Video Games / Consoles
  if (p.includes('game') || p.includes('gaming') || p.includes('playstation') || p.includes('xbox') || p.includes('nintendo') || p.includes('steam') || p.includes('fps')) {
    return {
      domain1: 'ign.com',
      domain2: 'gamespot.com',
      sources: [
        {
          title: `${clean} - Reviews, Walkthroughs & News`,
          domain: 'ign.com',
          brand: 'ign.com',
          href: 'https://www.ign.com',
        },
        {
          title: `${clean} - Gameplay Impressions & Guides`,
          domain: 'gamespot.com',
          brand: 'gamespot.com',
          href: 'https://www.gamespot.com',
        },
        {
          title: 'Game development, patch notes and industry news',
          domain: 'polygon.com',
          brand: 'polygon.com',
          href: 'https://www.polygon.com',
        },
        {
          title: 'Community player discussions and build strategies',
          domain: 'reddit.com',
          brand: 'reddit.com',
          href: 'https://www.reddit.com/r/gaming',
        },
        {
          title: 'Gameplay trailers and video breakdowns',
          domain: 'youtube.com',
          brand: 'youtube.com',
          href: 'https://www.youtube.com',
        },
      ],
    };
  }

  // 8. General Web Search default (5 completely distinct, iconic web domains)
  return {
    domain1: 'wikipedia.org',
    domain2: 'theverge.com',
    sources: [
      {
        title: `${clean} - Comprehensive Overview`,
        domain: 'wikipedia.org',
        brand: 'wikipedia.org',
        href: `https://en.wikipedia.org/wiki/${encodeURIComponent(clean)}`,
      },
      {
        title: `${clean} - Technology Analysis and Feature Coverage`,
        domain: 'theverge.com',
        brand: 'theverge.com',
        href: 'https://www.theverge.com',
      },
      {
        title: `${clean} - Global News Reporting & Fact-Checking`,
        domain: 'bbc.com',
        brand: 'bbc.com',
        href: 'https://www.bbc.com',
      },
      {
        title: 'Community debates, feedback and shared experiences',
        domain: 'reddit.com',
        brand: 'reddit.com',
        href: `https://www.reddit.com/search/?q=${encodeURIComponent(clean)}`,
      },
      {
        title: 'Video explainers, demonstrations and documentaries',
        domain: 'youtube.com',
        brand: 'youtube.com',
        href: `https://www.youtube.com/results?search_query=${encodeURIComponent(clean)}`,
      },
    ],
  };
}

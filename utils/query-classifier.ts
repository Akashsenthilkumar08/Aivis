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

  // 4. Programming / Python / Code / DevOps
  if (p.includes('code') || p.includes('python') || p.includes('java') || p.includes('api') || p.includes('database')) {
    return {
      domain1: 'github.com',
      domain2: 'stackoverflow.com',
      sources: [
        {
          title: `${clean} - Official Developer Documentation`,
          domain: 'developer.mozilla.org',
          brand: 'mdn',
          href: 'https://developer.mozilla.org',
        },
        {
          title: `${clean} - Open Source Implementations and Code`,
          domain: 'github.com',
          brand: 'github',
          href: 'https://github.com',
        },
        {
          title: 'Technical solutions, benchmarks and community Q&A',
          domain: 'stackoverflow.com',
          brand: 'stackoverflow',
          href: 'https://stackoverflow.com',
        },
        {
          title: 'Engineering articles, tutorials and deep-dives',
          domain: 'dev.to',
          brand: 'dev',
          href: 'https://dev.to',
        },
        {
          title: 'Architecture guidelines and package documentation',
          domain: 'medium.com',
          brand: 'medium',
          href: 'https://medium.com',
        },
      ],
    };
  }

  // 5. General Web Search default
  return {
    domain1: 'wikipedia.org',
    domain2: 'reuters.com',
    sources: [
      {
        title: `${clean} - Complete Overview`,
        domain: 'wikipedia.org',
        brand: 'wikipedia',
        href: `https://en.wikipedia.org/wiki/${encodeURIComponent(clean)}`,
      },
      {
        title: `${clean} - Analysis and verified reporting`,
        domain: 'reuters.com',
        brand: 'reuters',
        href: 'https://www.reuters.com',
      },
      {
        title: 'In-depth perspectives and technology coverage',
        domain: 'theverge.com',
        brand: 'theverge',
        href: 'https://www.theverge.com',
      },
      {
        title: 'Expert commentary and detailed guides',
        domain: 'medium.com',
        brand: 'medium',
        href: 'https://medium.com',
      },
      {
        title: 'Open community discussions and insights',
        domain: 'reddit.com',
        brand: 'reddit',
        href: `https://www.reddit.com/search/?q=${encodeURIComponent(clean)}`,
      },
    ],
  };
}

import { MarkdownContent } from '@backstage/core-components';
import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { HomePageWidgetBlueprint } from '@backstage/plugin-home-react/alpha';
import { Button, CircularProgress, Typography } from '@material-ui/core';
import { useCallback, useEffect, useState } from 'react';

const content = `
## Welcome to Backstage! 👋

Backstage is your developer portal — a single place to manage all your
software, services, and documentation.

### Quick Start

- **Explore the catalog** — Browse all your organization's software in
  the [Software Catalog](/catalog)
- **Create something new** — Use a [Software Template](/create) to
  scaffold a new project in minutes
- **Read the docs** — Find technical documentation for any service
  right from its catalog page

### Helpful Links

- [Backstage Documentation](https://backstage.io/docs)
- [Customizing Your Homepage](https://backstage.io/docs/getting-started/homepage)
- [Adding Plugins](https://backstage.io/docs/plugins)
- [Contributing](https://github.com/backstage/backstage/blob/master/CONTRIBUTING.md)

### How to Edit This Card

This widget is defined in \`packages/app/src/modules/home/homeModule.tsx\`.
You can update the markdown content there to welcome your team with
your own links and getting started tips.

To remove this card entirely, delete the getting started widget and
remove it from the home module's extensions array in this file.
`;

const gettingStartedWidget = HomePageWidgetBlueprint.make({
  name: 'getting-started',
  params: {
    name: 'GettingStarted',
    title: 'Getting Started',
    description: 'Tips and links to help you get started with Backstage',
    components: async () => ({
      Content: () => <MarkdownContent content={content} />,
    }),
  },
});

const programmingJokeWidget = HomePageWidgetBlueprint.make({
  name: 'programming-joke',
  params: {
    name: 'ProgrammingJoke',
    title: 'Random Joke',
    description: 'Shows a random programming joke',
    components: async () => ({
      Content: ProgrammingJokeContent,
    }),
  },
});

function ProgrammingJokeContent() {
  const [joke, setJoke] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);

  const loadJoke = useCallback(async () => {
    setLoading(true);
    setError(undefined);

    try {
      const response = await fetch(
        'https://v2.jokeapi.dev/joke/Programming?type=single&safe-mode',
      );
      if (!response.ok) {
        throw new Error(`Jokes API returned HTTP ${response.status}`);
      }

      const data: unknown = await response.json();
      if (
        typeof data !== 'object' ||
        data === null ||
        !('error' in data) ||
        data.error !== false ||
        !('joke' in data) ||
        typeof data.joke !== 'string'
      ) {
        throw new Error('Jokes API returned an invalid response');
      }

      setJoke(data.joke);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? `Could not load a joke: ${loadError.message}`
          : 'Could not load a joke. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJoke();
  }, [loadJoke]);

  let buttonLabel = 'Try again';
  if (loading) {
    buttonLabel = 'Loading...';
  } else if (joke) {
    buttonLabel = 'Another joke';
  }

  return (
    <>
      {loading && !joke && (
        <CircularProgress size={24} aria-label="Loading joke" />
      )}
      {joke && (
        <Typography
          variant="body2"
          paragraph
          style={{ whiteSpace: 'pre-line' }}
        >
          {joke}
        </Typography>
      )}
      {error && (
        <Typography variant="body2" color="error" role="alert">
          {error}
        </Typography>
      )}
      <Button
        color="primary"
        size="small"
        disabled={loading}
        onClick={() => void loadJoke()}
      >
        {buttonLabel}
      </Button>
    </>
  );
}

export const homeModule = createFrontendModule({
  pluginId: 'home',
  extensions: [gettingStartedWidget, programmingJokeWidget],
});

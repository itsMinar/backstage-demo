declare module '@aws/amazon-ecs-plugin-for-backstage/dist/components/Router.esm.js' {
  import type { ComponentType } from 'react';

  /**
   * Legacy (core-plugin-api era) entity tab component. It reads the annotated
   * entity from context and fetches services through the amazon-ecs API.
   */
  export const Router: ComponentType;
}

import { createApp } from '@backstage/frontend-defaults';
import catalogPlugin from '@backstage/plugin-catalog/alpha';
import { navModule } from './modules/nav';
import { homeModule } from './modules/home';
import { githubModule } from './modules/github';

export default createApp({
  features: [catalogPlugin, navModule, homeModule, githubModule],
});

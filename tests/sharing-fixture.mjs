import fs from 'node:fs';

export const activeId = JSON.parse(fs.readFileSync(new URL('../sharing/active.json', import.meta.url), 'utf8')).campaignId;
export const activeConfig = JSON.parse(fs.readFileSync(new URL('../sharing/campaigns/' + activeId + '.json', import.meta.url), 'utf8'));
export const firstShareUrl = resourceId => activeConfig.origin + '/share/' + activeId + '/' + resourceId + '/' + activeConfig.resources[resourceId].order[0] + '/';

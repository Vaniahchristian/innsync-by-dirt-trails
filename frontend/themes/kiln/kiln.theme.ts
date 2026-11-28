// The kiln theme. `astryx experimental theme editor` wrote this file once and never changes it again.
// The checked settings live in kiln.settings.json and the generated kiln.settings.ts;
// change them with `astryx experimental theme editor set kiln ...`. Add your own changes below: they win over the settings.
import {defineTheme} from '@astryxdesign/core/theme';
import {kilnSettings} from './kiln.settings';

export const kilnTheme = defineTheme({
  extends: kilnSettings,
  name: 'kiln',
});

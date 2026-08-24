import { getPublicModelCatalog } from '../../../lib/adapters/model-config';
import {
  isLoopbackSessionRequest,
  publicSessionModel,
  sessionModelSettingsEnabled,
} from '../../../lib/adapters/session-model-runtime';

export function GET(request: Request) {
  const models = getPublicModelCatalog(process.env);
  const sessionModel = sessionModelSettingsEnabled()
    && isLoopbackSessionRequest(request)
    ? publicSessionModel(request)
    : null;
  if (sessionModel && !models.some((model) => model.id === sessionModel.id)) models.unshift(sessionModel);
  return Response.json({ models }, { headers: { 'Cache-Control': 'no-store' } });
}

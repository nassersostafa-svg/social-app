import { decodeToken, TokenEnum } from '../../utils/security/token.security';
import type { HUserDocument } from '../../DB/model/User.model';

export interface IGraphqlContext {
  user: HUserDocument | null;
}

type HeaderBag = { get?: (name: string) => string | null | undefined };

const readAuthorization = (req: unknown): string => {
  const request = req as { headers?: HeaderBag; raw?: { headers?: Record<string, unknown> } };
  const fromHeaders = request?.headers?.get?.('authorization');
  if (fromHeaders) return fromHeaders;
  const raw = request?.raw?.headers?.authorization;
  return typeof raw === 'string' ? raw : '';
};

/**
 * Every GraphQL request is authenticated with the same bearer token as the REST
 * API. An invalid or missing token leaves `user` null and each resolver decides
 * whether that is allowed.
 */
export const graphqlContext = async (req: unknown): Promise<Record<PropertyKey, unknown>> => {
  const authorization = readAuthorization(req);
  if (!authorization) return { user: null };
  try {
    const { user } = await decodeToken({ authorization, tokenType: TokenEnum.access });
    return { user };
  } catch {
    return { user: null };
  }
};

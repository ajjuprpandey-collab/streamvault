import jwt from 'jsonwebtoken';
import { logger } from '../lib/logger';

const MUX_API_BASE = 'https://api.mux.com/video/v1';

function getAuthHeader(): string {
  const tokenId = process.env.MUX_TOKEN_ID || 'mock_token_id';
  const tokenSecret = process.env.MUX_TOKEN_SECRET || 'mock_token_secret';
  const credentials = Buffer.from(`${tokenId}:${tokenSecret}`).toString('base64');
  return `Basic ${credentials}`;
}

export const muxService = {
  // Direct Upload creation
  async createDirectUpload(isSignedPlayback: boolean = false): Promise<{ uploadId: string; uploadUrl: string }> {
    const isMock = !process.env.MUX_TOKEN_ID;
    if (isMock) {
      const mockId = `mock_upload_${Date.now()}`;
      return {
        uploadId: mockId,
        uploadUrl: `http://localhost:5000/api/mock/tus-upload/${mockId}`,
      };
    }

    try {
      const response = await fetch(`${MUX_API_BASE}/uploads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': getAuthHeader(),
        },
        body: JSON.stringify({
          cors_origin: process.env.FRONTEND_URL || 'http://localhost:3000',
          new_asset_settings: {
            playback_policy: [isSignedPlayback ? 'signed' : 'public'],
            mp4_support: 'standard',
            test: process.env.NODE_ENV !== 'production',
          },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Mux upload initialization failed: ${response.statusText} - ${errorText}`);
      }

      const payload = await response.json();
      return {
        uploadId: payload.data.id,
        uploadUrl: payload.data.url,
      };
    } catch (error) {
      logger.error(`Mux direct upload API error: ${error}`);
      throw error;
    }
  },

  // Asset deletion
  async deleteAsset(assetId: string): Promise<void> {
    if (!process.env.MUX_TOKEN_ID || assetId.startsWith('mock_')) {
      logger.info(`[MOCK DELETION] Deleted asset with id: ${assetId}`);
      return;
    }

    try {
      const response = await fetch(`${MUX_API_BASE}/assets/${assetId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': getAuthHeader(),
        },
      });

      if (!response.ok && response.status !== 404) {
        throw new Error(`Mux asset deletion failed: ${response.statusText}`);
      }
      logger.info(`Mux asset ${assetId} deleted successfully`);
    } catch (error) {
      logger.error(`Mux deleteAsset API error: ${error}`);
      throw error;
    }
  },

  // Generates JWT token to authorize access to signed playback URLs
  generateSignedPlaybackUrl(playbackId: string): string {
    const signingKeyId = process.env.MUX_SIGNING_KEY_ID;
    const privateKeyHex = process.env.MUX_SIGNING_PRIVATE_KEY;

    if (!signingKeyId || !privateKeyHex) {
      // In developer sandbox, returning playbackId with mock token parameter
      return `https://stream.mux.com/${playbackId}.m3u8?token=mock-developer-bypass-token`;
    }

    try {
      const expirationSeconds = Math.floor(Date.now() / 1000) + 12 * 60 * 60; // 12 hours expiry
      const privateKey = privateKeyHex.replace(/\\n/g, '\n');

      const token = jwt.sign(
        {
          sub: playbackId,
          aud: 'mux',
          exp: expirationSeconds,
          kid: signingKeyId,
        },
        privateKey,
        { algorithm: 'RS256' }
      );

      return `https://stream.mux.com/${playbackId}.m3u8?token=${token}`;
    } catch (e) {
      logger.error(`Failed signing Mux token: ${e}`);
      return `https://stream.mux.com/${playbackId}.m3u8`;
    }
  },

  // Retrieve signed thumbnail url
  generateSignedThumbnailUrl(playbackId: string): string {
    const signingKeyId = process.env.MUX_SIGNING_KEY_ID;
    const privateKeyHex = process.env.MUX_SIGNING_PRIVATE_KEY;

    if (!signingKeyId || !privateKeyHex) {
      return `https://image.mux.com/${playbackId}/thumbnail.jpg?width=640`;
    }

    try {
      const expirationSeconds = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
      const privateKey = privateKeyHex.replace(/\\n/g, '\n');

      const token = jwt.sign(
        {
          sub: playbackId,
          aud: 'mux',
          exp: expirationSeconds,
          kid: signingKeyId,
        },
        privateKey,
        { algorithm: 'RS256' }
      );

      return `https://image.mux.com/${playbackId}/thumbnail.jpg?width=640&token=${token}`;
    } catch (e) {
      logger.error(`Failed signing Mux image token: ${e}`);
      return `https://image.mux.com/${playbackId}/thumbnail.jpg?width=640`;
    }
  }
};

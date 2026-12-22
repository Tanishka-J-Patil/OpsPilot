const dns = require('dns').promises;
const net = require('net');
const env = require('../config/env');
const ApiError = require('./ApiError');

/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback,
 * link-local, multicast, or cloud metadata range (SSRF protection).
 */
const isPrivateOrReservedIp = (ip) => {
  if (!ip) return true;

  // Normalize IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  let normalized = ip.toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) {
      normalized = mapped;
    }
  }

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map((n) => parseInt(n, 10));
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true; // unspecified / loopback
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // fc00::/7 ULA
    if (
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    ) {
      return true; // fe80::/10 link-local
    }
    if (normalized.startsWith('ff')) return true; // multicast
    return false;
  }

  return true;
};

const isExplicitlyAllowedDemoUrl = (parsedUrl) => {
  if (!env.ALLOW_DEMO_ENDPOINTS) return false;
  const origin = parsedUrl.origin.toLowerCase();
  const allowedOrigins = env.ALLOWED_DEMO_ORIGINS.map((o) => o.toLowerCase());
  if (!allowedOrigins.includes(origin)) return false;

  // Only allow explicit demo routes on local demo origins
  return parsedUrl.pathname.startsWith('/api/demo/');
};

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
]);

/**
 * Validates a monitoring target URL synchronously (syntax, scheme, credentials, demo allowlist).
 * Does not perform DNS resolution.
 */
const validateUrlFormat = (rawUrl) => {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ApiError(400, 'Invalid service URL format.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new ApiError(400, 'Only http:// and https:// monitoring URLs are permitted.');
  }

  if (parsed.username || parsed.password) {
    throw new ApiError(400, 'Monitoring URLs must not contain embedded credentials.');
  }

  const isDemo = isExplicitlyAllowedDemoUrl(parsed);
  if (isDemo) {
    return { parsed, isDemo: true };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new ApiError(
      400,
      'Internal or localhost monitoring URLs are blocked for security (SSRF protection). Only explicitly configured /api/demo/* endpoints are allowed locally.'
    );
  }

  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    throw new ApiError(
      400,
      'Private, loopback, link-local, or reserved IP addresses are blocked (SSRF protection).'
    );
  }

  return { parsed, isDemo: false };
};

/**
 * Performs full SSRF validation including DNS lookup for non-demo targets.
 */
const validateMonitoringTarget = async (rawUrl) => {
  const { parsed, isDemo } = validateUrlFormat(rawUrl);
  if (isDemo) {
    return { parsed, isDemo: true, resolvedIps: [] };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new ApiError(400, 'Target IP address is in a blocked private or reserved range.');
    }
    return { parsed, isDemo: false, resolvedIps: [hostname] };
  }

  let addresses = [];
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new ApiError(400, `Unable to resolve hostname "${hostname}".`);
  }

  if (!addresses.length) {
    throw new ApiError(400, `Hostname "${hostname}" did not resolve to any IP address.`);
  }

  for (const record of addresses) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new ApiError(
        400,
        `Target hostname resolves to a blocked private or reserved IP address (${record.address}).`
      );
    }
  }

  return { parsed, isDemo: false, resolvedIps: addresses.map((a) => a.address) };
};

module.exports = {
  isPrivateOrReservedIp,
  isExplicitlyAllowedDemoUrl,
  validateUrlFormat,
  validateMonitoringTarget,
};

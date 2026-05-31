const DEFAULT_TIMEOUT_MS = parseInt(process.env.ML_TIMEOUT_MS || '3000', 10);

function getMlBaseUrl() {
  return (process.env.ML_SERVICE_URL || '').replace(/\/$/, '');
}

function publicIncidentPayload(incident) {
  return {
    id: incident._id?.toString(),
    tenant_id: incident.tenantId,
    title: incident.title,
    description: incident.description || '',
    category: incident.category,
    severity: incident.effectiveSeverity || incident.severity,
    area_name: incident.areaName,
    pincode: incident.pincode,
    location: incident.location,
    created_at: incident.createdAt,
  };
}

export async function analyzeIncident(incident, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const baseUrl = getMlBaseUrl();
  if (!baseUrl) {
    return { skipped: true, reason: 'ML_SERVICE_URL_not_set' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${baseUrl}/incident/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(publicIncidentPayload(incident)),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { skipped: true, reason: `ml_http_${response.status}` };
    }

    return response.json();
  } catch (error) {
    return {
      skipped: true,
      reason: error.name === 'AbortError' ? 'ml_timeout' : 'ml_unavailable',
      message: error.message,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function shadowAnalyzeIncident(incident) {
  analyzeIncident(incident)
    .then((result) => {
      if (result?.skipped && process.env.NODE_ENV !== 'production') {
        console.log(`[ML] Shadow analysis skipped: ${result.reason}`);
      }
    })
    .catch((error) => {
      console.warn('[ML] Shadow analysis failed:', error.message);
    });
}

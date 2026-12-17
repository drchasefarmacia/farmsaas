/**
 * Crea automáticamente los 13 Metacampos ISP (RM 2271) en Shopify
 * usando la Admin GraphQL API (Dev Dashboard Client Credentials o Token).
 *
 * Uso: node scripts/setup-shopify-metafields.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const envPath = path.resolve('apps/admin/.env.local');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const shopDomain = (process.env.SHOPIFY_STORE_DOMAIN || '')
  .replace(/^https?:\/\//, '')
  .replace(/\/$/, '');

if (!shopDomain) {
  console.error('Falta SHOPIFY_STORE_DOMAIN en apps/admin/.env.local');
  process.exit(1);
}

async function getAccessToken() {
  if (process.env.SHOPIFY_ADMIN_ACCESS_TOKEN) {
    return process.env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  }
  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    console.error('Falta SHOPIFY_CLIENT_ID y SHOPIFY_CLIENT_SECRET (o SHOPIFY_ADMIN_ACCESS_TOKEN) en apps/admin/.env.local');
    process.exit(1);
  }
  const res = await fetch(`https://${shopDomain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    console.error('Error obteniendo token Shopify:', data);
    process.exit(1);
  }
  return data.access_token;
}

const definitions = [
  {
    name: 'Principio activo (DCI)',
    namespace: 'custom',
    key: 'principio_activo',
    type: 'single_line_text_field',
    description: 'Denominación Común Internacional del principio activo (Art. 87° K).',
  },
  {
    name: 'Forma farmacéutica',
    namespace: 'custom',
    key: 'forma_farmaceutica',
    type: 'single_line_text_field',
    description: 'Comprimidos, cápsulas, jarabe, crema, etc.',
  },
  {
    name: 'Dosis por forma farmacéutica',
    namespace: 'custom',
    key: 'dosis',
    type: 'single_line_text_field',
    description: 'Ej: 500 mg por comprimido, 30 mg / 5 mL.',
  },
  {
    name: 'Condición de venta ISP',
    namespace: 'custom',
    key: 'condicion_venta',
    type: 'single_line_text_field',
    validations: [
      {
        name: 'choices',
        value: JSON.stringify([
          'venta_directa',
          'receta_simple',
          'receta_retenida',
          'receta_retenida_stock',
          'receta_cheque',
        ]),
      },
    ],
  },
  {
    name: 'Unidades / contenido del envase',
    namespace: 'custom',
    key: 'unidades_envase',
    type: 'number_decimal',
    description: 'Cantidad total de comprimidos, gramos o mL para calcular precio fraccionado.',
  },
  {
    name: 'Unidad de precio fraccionado',
    namespace: 'custom',
    key: 'unidad_fraccion',
    type: 'single_line_text_field',
    validations: [{ name: 'choices', value: JSON.stringify(['unit', '100g', '100ml']) }],
  },
  {
    name: 'Convenio CENABAST',
    namespace: 'custom',
    key: 'es_cenabast',
    type: 'boolean',
  },
  {
    name: 'Bioequivalente',
    namespace: 'custom',
    key: 'es_bioequivalente',
    type: 'boolean',
  },
  {
    name: 'Petitorio Mínimo (223)',
    namespace: 'custom',
    key: 'es_petitorio_minimo',
    type: 'boolean',
  },
  {
    name: 'Estado de disponibilidad ISP',
    namespace: 'custom',
    key: 'estado_isp',
    type: 'single_line_text_field',
    validations: [
      {
        name: 'choices',
        value: JSON.stringify(['AVAILABLE', 'AGOTADO', 'SOLO_VENTA_LOCAL', 'NO_DISPONIBLE']),
      },
    ],
  },
  {
    name: 'Carta de desabastecimiento (URL)',
    namespace: 'custom',
    key: 'carta_desabastecimiento_url',
    type: 'url',
  },
  {
    name: 'Folleto / advertencias (solo venta directa)',
    namespace: 'custom',
    key: 'folleto_paciente',
    type: 'multi_line_text_field',
  },
  {
    name: 'Alternativas Bioequivalentes',
    namespace: 'custom',
    key: 'bioequivalentes',
    type: 'list.product_reference',
    description: 'Productos bioequivalentes de misma dosis y forma farmacéutica (Art. 87° F).',
  },
];

const mutation = `
mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {
  metafieldDefinitionCreate(definition: $definition) {
    createdDefinition {
      id
      name
      namespace
      key
    }
    userErrors {
      field
      message
      code
    }
  }
}
`;

const token = await getAccessToken();
console.log(`Conectado a ${shopDomain}. Creando ${definitions.length} metacampos ISP...`);

for (const def of definitions) {
  const res = await fetch(`https://${shopDomain}/admin/api/2025-01/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': token,
    },
    body: JSON.stringify({
      query: mutation,
      variables: {
        definition: {
          ...def,
          ownerType: 'PRODUCT',
          access: { storefront: 'PUBLIC_READ' },
        },
      },
    }),
  });

  const json = await res.json();
  const payload = json?.data?.metafieldDefinitionCreate;
  if (payload?.createdDefinition) {
    console.log(`✓ Creado: ${def.namespace}.${def.key}`);
  } else if (payload?.userErrors?.some((e) => e.code === 'TAKEN')) {
    console.log(`• Ya existe: ${def.namespace}.${def.key}`);
  } else {
    console.error(`✗ Error en ${def.namespace}.${def.key}:`, payload?.userErrors || json.errors);
  }
}

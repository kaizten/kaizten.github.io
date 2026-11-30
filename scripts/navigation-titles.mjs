// Navigation labels are independent of Markdown headings and code examples.
// Keys are source route IDs without the .md extension or a trailing /index.
const routeTitles = {
  'internship/ull': 'Universidad de La Laguna',
  'internship/ulpgc': 'Universidad de Las Palmas de Gran Canaria',
  'internship/unir': 'Universidad Internacional de La Rioja',
  'partners/la-gaviota': 'La Gaviota',
  'partners/sagulpa': 'SAGULPA',
};

// Labels shared by pages with the same filename in different sections.
const pageTitles = {
  apis: 'APIs',
  bash: 'Bash',
  cplex: 'CPLEX',
  ddd: 'DDD',
  grafana: 'Grafana',
  ia: 'IA',
  java: 'Java',
  postgresql: 'PostgreSQL',
  simpy: 'SimPy',
  typescript: 'TypeScript',
  vscode: 'Visual Studio Code',
  vuejs: 'Vue.js',
  'github-issues': 'GitHub Issues',
  'github-issue-manager': 'GitHub Issue Manager',
  'comunicacion-slack': 'Comunicación mediante Slack',
  infrastructure: 'Infrastructure',
  'informacion-informes': 'Información de informes',
  'particion-ubuntu': 'Partición Ubuntu',
  issues_app: 'Issues App',
  'issues_full-stack': 'Issues Full-stack',
  'issues_full-stack_existing-project': 'Issues Full-stack Existing Project',
  'issues_java-component': 'Issues Java Component',
  'issues_python-component': 'Issues Python Component',
  'issues_practicas-empresa': 'Issues Prácticas Empresa',
  'issues_ull-grado-matematicas_modelos-de-optimizacion': 'Issues ULL Grado Matemáticas: Modelos de Optimización',
  'issues_ull-grado-matematicas_visualizacion-de-datos': 'Issues ULL Grado Matemáticas: Visualización de Datos',
  jwt: 'JWT',
};

export function navigationTitle(id) {
  const key = id.replace(/\/index$/, '');
  const name = key.split('/').at(-1);
  return routeTitles[key] ?? pageTitles[name] ?? name
    .split(/[-_\s]+/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

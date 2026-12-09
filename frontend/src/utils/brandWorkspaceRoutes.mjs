export const brandWorkspacePath = '/dashboard/brand-workspace';
export const productWorkspacePath = `${brandWorkspacePath}/products`;
export const workspaceLibraryPath = `${brandWorkspacePath}/library`;
export const designStudioPath = `${brandWorkspacePath}/design-studio`;
export const instantQuotationPath = `${brandWorkspacePath}/instant-quotation`;

export function studioVersionPath({ projectId, revisionId }) {
  return `${designStudioPath}?${new URLSearchParams({ project: projectId, revision: revisionId })}`;
}

const workspaceSections = ['overview', 'products', 'library', 'procurement', 'messages', 'settings', 'design-studio', 'instant-quotation'];

export function getBrandWorkspaceRoute(pathname) {
  const path = /^\/ai-mockup-generator\/?$/i.test(pathname)
    ? designStudioPath
    : pathname.replace(/^\/brand-workspace(?=\/|$)/i, brandWorkspacePath);
  const relative = path.toLowerCase().slice(brandWorkspacePath.length);
  if (!path.toLowerCase().startsWith(brandWorkspacePath) || (relative && !relative.startsWith('/'))) return null;
  const section = relative.split('/')[1] || 'overview';
  return { path, section: workspaceSections.includes(section) ? section : 'overview' };
}

export const canAccessBrandWorkspace = (user) => ['fundraiser', 'manager', 'org_leader'].includes(user?.role);

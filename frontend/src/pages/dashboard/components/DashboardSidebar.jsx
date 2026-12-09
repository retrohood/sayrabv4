import {
  LayoutDashboard,
  Megaphone,
  Settings,
  LogOut,
  ShoppingBag,
  Calculator,
  FileText,
  PackageCheck,
  Receipt,
  HeartHandshake,
  Share2,
  Bell,
  ShoppingCart,
  Truck,
  PlusCircle,
  Wallet,
  Sparkles,
  Shirt,
  Library,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { designStudioPath, instantQuotationPath, productWorkspacePath, workspaceLibraryPath } from '../../../utils/brandWorkspaceRoutes.mjs';

const workspaceItems = [
  { section: 'Brand Workspace' },
  { id: 'workspace-design-studio', label: 'Design Studio', icon: Sparkles, to: designStudioPath },
  { id: 'workspace-products', label: 'Products', icon: Shirt, to: productWorkspacePath },
  { id: 'workspace-library', label: 'Library', icon: Library, to: workspaceLibraryPath },
  { id: 'workspace-instant-quotation', label: 'Instant Quotation', icon: Calculator, to: instantQuotationPath },
];

export default function DashboardSidebar({
  activeTab,
  setActiveTab,
  isSidebarOpen,
  setIsSidebarOpen,
  useNavigationDrawer = false,
  isFundraiser,
  canOpenWorkspace,
  logout,
  cartCount = 0,
}) {
  const navigate = useNavigate();
  const fundraiserItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'campaigns', label: 'My Campaigns', icon: Megaphone },
    { id: 'fundraising', label: 'Fundraising', icon: PlusCircle, badge: 'Create' },
    { id: 'online_store', label: 'Online Store', icon: ShoppingBag, badge: 'Customizer' },
    ...(canOpenWorkspace ? workspaceItems : []),
    { section: 'Manufacturing & Orders' },
    { id: 'bulk_quotation_orders', label: 'Bulk & Sample Orders', icon: FileText },
    { id: 'fundraiser_orders', label: 'Orders Received', icon: PackageCheck },
    ...(!canOpenWorkspace ? [{ id: 'instant_quotation', label: 'Instant Quotation', icon: Calculator }] : []),
    { section: 'Preferences' },
    { id: 'payouts', label: 'Withdrawals', icon: Wallet },
    { id: 'settings', label: 'Account Settings', icon: Settings },
  ];

  const donorItems = [
    { id: 'donor_overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'donor_donations', label: 'My Donations', icon: Receipt },
    { id: 'donor_supported', label: 'Supported Causes', icon: HeartHandshake },
    { id: 'donor_referral', label: 'Referral & Sharing', icon: Share2 },
    { id: 'donor_notifications', label: 'Notifications', icon: Bell },
    { section: 'Store & Fulfillment' },
    { id: 'buyer_cart', label: 'My Cart', icon: ShoppingCart, count: cartCount },
    { id: 'buyer_tracking', label: 'Order Tracking', icon: Truck },
    { section: 'Preferences' },
    { id: 'settings', label: 'Account Settings', icon: Settings },
  ];

  const menuItems = isFundraiser ? fundraiserItems : donorItems;
  const activeColors = isFundraiser
    ? 'bg-[#89ca2e] text-[#10182b] hover:bg-[#78b327] shadow-xs'
    : 'bg-[#89ca2e]/10 text-[#367c35] border-r-4 border-[#89ca2e] shadow-xs';

  const handleSelectTab = (tabId, to) => {
    if (to) navigate(to);
    else setActiveTab(tabId);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (useNavigationDrawer || window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isSidebarOpen && (
        <div
          className={`fixed inset-0 bg-black/40 z-30 backdrop-blur-xs transition-opacity ${useNavigationDrawer ? 'top-20' : 'lg:hidden'}`}
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar Container */}
      <aside
        id="dashboard-sidebar"
        aria-label="Dashboard sidebar"
        inert={useNavigationDrawer && !isSidebarOpen}
        className={`fixed top-20 left-0 z-40 h-[calc(100dvh-5rem)] w-64 shrink-0 bg-white border-r border-[#e5e9e3] flex flex-col justify-between transition-transform duration-300 ease-in-out ${useNavigationDrawer ? 'shadow-xl' : 'lg:sticky'} ${
          isSidebarOpen ? 'translate-x-0' : useNavigationDrawer ? '-translate-x-full invisible' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Navigation Links Scrollable Area */}
        <div className="flex-1 overflow-y-auto py-5 px-3 space-y-1">
          {menuItems.map((item, index) => {
            if (item.section) {
              return (
                <div
                  key={`sec-${index}`}
                  className="pt-4 pb-1 px-3 text-[10px] font-black uppercase tracking-wider text-[#64748b]"
                >
                  {item.section}
                </div>
              );
            }

            const Icon = item.icon;
            // Map legacy aliases
            const isTabActive =
              activeTab === item.id ||
              (item.id === 'workspace-instant-quotation' && activeTab === 'instant_quotation') ||
              (item.id === 'fundraising' && activeTab === 'new_campaign') ||
              (item.id === 'donor_overview' && activeTab === 'overview' && !isFundraiser);

            return (
              <button
                key={item.id}
                type="button"
                aria-current={isTabActive ? 'page' : undefined}
                onClick={() => handleSelectTab(item.id, item.to)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isTabActive
                    ? activeColors
                    : 'text-[#64748b] hover:text-[#10182b] hover:bg-[#f7f9f5]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon size={17} />
                  <span>{item.label}</span>
                </div>

                {item.badge && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-[#89ca2e]/20 text-[#367c35]">
                    {item.badge}
                  </span>
                )}

                {item.count > 0 && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-[#367c35] text-white">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom User / Logout Box */}
        <div className="p-4 border-t border-[#e5e9e3]">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100/80 transition-colors cursor-pointer"
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

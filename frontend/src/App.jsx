import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Campaigns from './pages/Campaigns';
import CampaignDetail from './pages/CampaignDetail';
import Auth from './pages/Auth';
import StartCampaign from './pages/StartCampaign';
import CreateCampaign from './pages/CreateCampaign';
import Store from './pages/Store';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderTracking from './pages/OrderTracking';
import Reviews from './pages/Reviews';
import About from './pages/About';
import Dashboard from './pages/Dashboard';
import AdminPortal from './pages/admin/AdminPortal';
import ManufacturerPortal from './pages/manufacturer/ManufacturerPortal';
import InstantQuotation from './pages/InstantQuotation';
import BrandWorkspace from './pages/BrandWorkspace';

const AiMockupGenerator = lazy(() => import('./pages/AiMockupGenerator'));
const SharedDesign = lazy(() => import('./pages/SharedDesign'));

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/campaigns" element={<Campaigns />} />
            <Route path="/campaigns/:slug" element={<CampaignDetail />} />
            <Route path="/campaign/:slug" element={<CampaignDetail />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/start-campaign" element={<StartCampaign />} />
            <Route
              path="/create-campaign"
              element={
                <ProtectedRoute roles={['manager', 'fundraiser']}>
                  <CreateCampaign />
                </ProtectedRoute>
              }
            />
            <Route path="/store" element={<Store />} />
            <Route path="/product/:id" element={<ProductDetail />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/order/:id" element={<OrderTracking />} />
            <Route path="/reviews" element={<Reviews />} />
            <Route path="/about" element={<About />} />
            <Route path="/instant-quotation" element={<InstantQuotation />} />
            <Route path="/quotation" element={<InstantQuotation />} />
            <Route path="/ai-mockup-generator" element={<Suspense fallback={<div className="p-12 text-center text-sm text-[#64748b]">Opening the design studio…</div>}><AiMockupGenerator /></Suspense>} />
            <Route path="/design-preview/:token" element={<Suspense fallback={<div className="p-12 text-center text-sm text-[#64748b]">Opening the shared design…</div>}><SharedDesign /></Suspense>} />
            <Route
              path="/brand-workspace/*"
              element={
                <ProtectedRoute roles={['manager', 'fundraiser']}>
                  <BrandWorkspace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/*"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route path="/admin/*" element={<AdminPortal />} />
            <Route path="/manufacturer/*" element={<ManufacturerPortal />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AuthProvider>
  );
}

import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Home from './pages/Home.jsx';
import Search from './pages/Search.jsx';
import VenueDetail from './pages/VenueDetail.jsx';
import KittyParty from './pages/KittyParty.jsx';
import Vendors from './pages/Vendors.jsx';
import VendorDetail from './pages/VendorDetail.jsx';
import SafetyPromise from './pages/SafetyPromise.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import NotFound from './pages/NotFound.jsx';
import { Loading } from './components/States.jsx';

// Signed-in areas are split into their own chunks so the public site loads faster

const CustomerDashboard = lazy(() => import('./pages/customer/Dashboard.jsx'));
const BookingDetail = lazy(() => import('./pages/customer/BookingDetail.jsx'));
const OwnerDashboard = lazy(() => import('./pages/owner/OwnerDashboard.jsx'));
const VenueForm = lazy(() => import('./pages/owner/VenueForm.jsx'));
const ManageVenue = lazy(() => import('./pages/owner/ManageVenue.jsx'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'));
export default function App() {
  return (
    <Suspense fallback={<Loading />}>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="venues" element={<Search />} />
        <Route path="venues/:id" element={<VenueDetail />} />
        <Route path="kitty-party" element={<KittyParty />} />
        <Route path="vendors" element={<Vendors />} />
        <Route path="vendors/:id" element={<VendorDetail />} />
        <Route path="safety" element={<SafetyPromise />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />

        <Route path="dashboard" element={<ProtectedRoute roles={['customer']}><CustomerDashboard /></ProtectedRoute>} />
        <Route path="bookings/:id" element={<ProtectedRoute><BookingDetail /></ProtectedRoute>} />

        <Route path="owner" element={<ProtectedRoute roles={['owner']}><OwnerDashboard /></ProtectedRoute>} />
        <Route path="owner/venues/new" element={<ProtectedRoute roles={['owner']}><VenueForm /></ProtectedRoute>} />
        <Route path="owner/venues/:id" element={<ProtectedRoute roles={['owner']}><ManageVenue /></ProtectedRoute>} />

        <Route path="admin" element={<ProtectedRoute roles={['admin']}><AdminDashboard /></ProtectedRoute>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </Suspense>
  );
}

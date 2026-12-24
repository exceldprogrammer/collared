import { Routes, Route } from 'react-router-dom';
import { CartProvider } from './lib/cart.jsx';
import { ScrollToTop } from './components/ScrollToTop.jsx';
import Home from './pages/Home.jsx';
import Shirts from './pages/Shirts.jsx';
import Product from './pages/Product.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import Order from './pages/Order.jsx';
import Privacy from './pages/Privacy.jsx';
import NotFound from './pages/NotFound.jsx';
import { AdminProvider, RequireAdmin } from './lib/adminAuth.jsx';
import AdminLogin from './pages/admin/Login.jsx';
import AdminProducts from './pages/admin/Products.jsx';
import AdminProductEdit from './pages/admin/ProductEdit.jsx';
import AdminOrders from './pages/admin/Orders.jsx';
import AdminOrderDetail from './pages/admin/OrderDetail.jsx';
import AdminCustomers from './pages/admin/Customers.jsx';
import AdminCustomerDetail from './pages/admin/CustomerDetail.jsx';

const guard = (el) => <RequireAdmin>{el}</RequireAdmin>;

// Admin pages share one provider that checks the session once.
function AdminRoutes() {
  return (
    <AdminProvider>
      <Routes>
        <Route path="login" element={<AdminLogin />} />
        <Route index element={guard(<AdminProducts />)} />
        <Route path="products/new" element={guard(<AdminProductEdit />)} />
        <Route path="products/:id" element={guard(<AdminProductEdit />)} />
        <Route path="orders" element={guard(<AdminOrders />)} />
        <Route path="orders/:id" element={guard(<AdminOrderDetail />)} />
        <Route path="customers" element={guard(<AdminCustomers />)} />
        <Route path="customers/:id" element={guard(<AdminCustomerDetail />)} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AdminProvider>
  );
}

export default function App() {
  return (
    <CartProvider>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/shirts" element={<Shirts />} />
        <Route path="/shirts/:slug" element={<Product />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/order/:reference" element={<Order />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/admin/*" element={<AdminRoutes />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </CartProvider>
  );
}

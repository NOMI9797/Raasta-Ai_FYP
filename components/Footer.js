import Link from "next/link";
import config from "@/config";
import Logo from "./brand/Logo";

const Footer = () => {
  return (
    <footer className="border-t border-base-300 bg-base-200/50">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-6 py-14 md:flex-row md:justify-between lg:px-8">
        <div className="max-w-xs">
          <Link href="/" aria-label="Raasta-AI home">
            <Logo size={28} />
          </Link>
          <p className="mt-3 text-sm leading-relaxed text-base-content/60">AI-powered recruitment and client acquisition.</p>
          <p className="mt-4 text-xs text-base-content/60">© {new Date().getFullYear()} {config.appName}</p>
        </div>
        <div className="grid grid-cols-2 gap-10 text-sm">
          <div>
            <p className="font-semibold">Product</p>
            <ul className="mt-3 space-y-2 text-base-content/65">
              <li><Link href="/#how-it-works" className="hover:text-base-content">How it works</Link></li>
              <li><Link href="/#features" className="hover:text-base-content">Features</Link></li>
              <li><Link href="/#faq" className="hover:text-base-content">FAQ</Link></li>
              {config.mailgun.supportEmail && (
                <li><a href={`mailto:${config.mailgun.supportEmail}`} className="hover:text-base-content">Support</a></li>
              )}
            </ul>
          </div>
          <div>
            <p className="font-semibold">Legal</p>
            <ul className="mt-3 space-y-2 text-base-content/65">
              <li><Link href="/tos" className="hover:text-base-content">Terms of service</Link></li>
              <li><Link href="/privacy-policy" className="hover:text-base-content">Privacy policy</Link></li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;

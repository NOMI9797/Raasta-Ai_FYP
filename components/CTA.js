import ButtonSignin from "./ButtonSignin";

const CTA = () => {
  return (
    <section className="px-6 pb-20 lg:px-8 lg:pb-28">
      <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-secondary px-8 py-16 text-center text-primary-content md:py-20">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <h2 className="relative text-3xl font-extrabold tracking-tight md:text-4xl">Start with one job or one campaign</h2>
        <p className="relative mx-auto mt-4 max-w-xl text-lg opacity-90">
          Set it up in a few minutes. Raasta-AI shows you the next step at every point.
        </p>
        <div className="relative mt-8 flex justify-center">
          <ButtonSignin text="Get started free" extraStyle="bg-white text-primary border-0 hover:bg-white/90" />
        </div>
      </div>
    </section>
  );
};

export default CTA;

import { Link } from "react-router-dom";
import { FaArrowLeft } from "react-icons/fa6";

const BackButton = ({ to = "/", state, label = "Back" }) => (
    <Link
        to={to}
        state={state}
        aria-label={label}
        className="flex size-11 shrink-0 items-center justify-center rounded-full border border-transparent text-text-2 transition-colors duration-150 hover:bg-accent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
        <FaArrowLeft className="size-4" />
    </Link>
);

export default BackButton;

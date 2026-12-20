import { Link as RouterLink } from 'react-router-dom'

/* a link inside the budget system; the router adds /admin/budget in front */
export const Link = ({ href, ...rest }) => <RouterLink to={href} {...rest} />

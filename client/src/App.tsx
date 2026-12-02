import { Redirect, Route, Switch } from "wouter";
import { AppLayout } from "@/components/AppLayout";
import Landing from "@/pages/Landing";
import Pricing from "@/pages/Pricing";
import Guide from "@/pages/Guide";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import Join from "@/pages/Join";
import Offer from "@/pages/Offer";
import Survey from "@/pages/Survey";
import Unsubscribe from "@/pages/Unsubscribe";
import { Privacy, Terms } from "@/pages/Legal";
import NotFound from "@/pages/NotFound";
import Dashboard from "@/pages/Dashboard";
import Members from "@/pages/Members";
import CheckIn from "@/pages/CheckIn";
import Rewards from "@/pages/Rewards";
import Campaigns from "@/pages/Campaigns";
import Calendar from "@/pages/Calendar";
import Automations from "@/pages/Automations";
import QrCode from "@/pages/QrCode";
import Playbook from "@/pages/Playbook";
import Team from "@/pages/Team";
import Feedback from "@/pages/Feedback";
import Integrations from "@/pages/Integrations";
import SettingsPage from "@/pages/SettingsPage";
import Admin from "@/pages/Admin";

const appPages: [string, () => JSX.Element][] = [
  ["/app", Dashboard],
  ["/members", Members],
  ["/check-in", CheckIn],
  ["/rewards", Rewards],
  ["/campaigns", Campaigns],
  ["/calendar", Calendar],
  ["/automations", Automations],
  ["/qr-code", QrCode],
  ["/playbook", Playbook],
  ["/team", Team],
  ["/feedback", Feedback],
  ["/integrations", Integrations],
  ["/settings", SettingsPage],
  ["/admin", Admin],
];

export default function App() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/pricing" component={Pricing} />
      <Route path="/guide" component={Guide} />
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/signup">
        <Redirect to="/register" />
      </Route>
      <Route path="/join/:slug" component={Join} />
      <Route path="/o/:token" component={Offer} />
      <Route path="/s/:token" component={Survey} />
      <Route path="/u/:token" component={Unsubscribe} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/terms" component={Terms} />
      {appPages.map(([path, Page]) => (
        <Route key={path} path={path}>
          <AppLayout>
            <Page />
          </AppLayout>
        </Route>
      ))}
      <Route component={NotFound} />
    </Switch>
  );
}

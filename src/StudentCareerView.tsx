import {Timeline,Radar} from './Charts';
import type {Career,Criteria} from './domain';
import {TimelineHeading} from './ResponsiveTimeline';

/** Same charts as the student dashboard, without editing callbacks. */
export default function StudentCareerView({career,criteria}:{career:Career;criteria:Criteria}){
 return <div className="student-career-view">
  <section className="panel"><div className="panel-head"><h2><TimelineHeading/></h2></div><Timeline career={career}/></section>
  <section className="panel"><div className="panel-head"><h2>취업 준비 현황</h2></div><Radar career={career} criteria={criteria}/></section>
 </div>;
}

/* SAMPLE DATA ONLY. Delete this file once Supabase supplies real records. */
const today=()=>new Date(Date.now()+6*36e5).toISOString().slice(0,10);   // Dhaka date
const addDays=n=>new Date(Date.parse(today())+n*864e5).toISOString().slice(0,10);
function seed(){
  const pharmacies=[
    ['Campus Care Pharmacy','Main Gate, Daffodil Smart City',0.2,0,24,4.7],
    ['Green Life Pharma','Changaon Bazar Road',0.6,8,23,4.5],
    ['Night Owl Medico','Birulia Bus Stand',1.1,0,24,4.4],
    ['Health Point','Khagan Market',1.4,9,22,4.2],
    ['Shanti Drug House','Dattapara Road',0.9,8,21,4.3],
    ['City Pharmacy','Ashulia Road',2.0,9,23,4.1],
    ['Student Friend Pharmacy','Hostel Lane',0.4,10,22,4.6]
  ].map((p,i)=>({id:i+1,name:p[0],address:p[1],km:p[2],open:p[3],close:p[4],base:p[5],phone:'00000-00000'+(i+1),status:'approved'}));
  // name, brand (maker), generic, form, strength, release, verified
  // "verified" here is SAMPLE verification. A pharmacist must check real records before launch.
  const medicines=[
    ['Napa 500','Beximco','Paracetamol','Tablet','500 mg','Immediate',true],['Ace 500','Square','Paracetamol','Tablet','500 mg','Immediate',true],
    ['Seclo 20','Square','Omeprazole','Capsule','20 mg','Delayed',true],['Losectil 20','Eskayef','Omeprazole','Capsule','20 mg','Delayed',true],
    ['Fexo 120','Square','Fexofenadine','Tablet','120 mg','Immediate',true],['Monas 10','Acme','Montelukast','Tablet','10 mg','Immediate',true],
    ['Zimax 500','Square','Azithromycin','Tablet','500 mg','Immediate',true],['Ciprocin 500','Square','Ciprofloxacin','Tablet','500 mg','Immediate',false],
    ['Orsaline-N','SMC','Oral rehydration salts','Sachet','1 sachet','Immediate',true],['Mixtard 30','Novo Nordisk','Human insulin','Vial','100 IU/ml (30/70)','Premixed',true],
    ['Napa Extend','Beximco','Paracetamol','Tablet','665 mg','Extended',true],['Napa Syrup','Beximco','Paracetamol','Syrup','120 mg/5 ml','Immediate',true]
  ].map((m,i)=>({id:i+1,name:m[0],brand:m[1],generic:m[2],form:m[3],strength:m[4],release:m[5],verified:m[6]}));
  const prices=[12,11,70,80,90,175,350,150,6,420,20,35];
  const stock=[];
  pharmacies.forEach(p=>medicines.forEach((m,j)=>{
    if(m.id===10||(p.id+j)%5===0)return;
    stock.push({ph:p.id,med:m.id,price:prices[j]+((p.id*j)%3),qty:(p.id*7+j*11)%30});
  }));
  // Sample batches. A few are near or past expiry so the alerts can be seen.
  const near={1:-3,2:5,3:12,4:25},batches=[];let n=1;
  stock.forEach((x,i)=>{const d=x.ph===1&&near[i+1]!==undefined?near[i+1]:200+(i%9)*40;
    batches.push({id:n,ph:x.ph,med:x.med,no:'S-'+(100+n++),mfg:addDays(-200),exp:addDays(d),qty:x.qty})});
  return{pharmacies,medicines,stock,batches,reminders:[],
    users:[{id:1,name:'Demo Student',email:'student@demo.test',password:'demo123',phone:'00000-000000',address:'Hostel Lane',role:'customer',active:true},
           {id:2,name:'Demo Admin',email:'admin@demo.test',password:'admin123',role:'admin',active:true}],
    orders:[],requests:[],reviews:[{id:1,ph:1,user:'Sample student',rating:5,text:'Open late and quick to help. (Sample review)'}],
    notes:[],messages:[],session:null,cart:[],next:1001};
}


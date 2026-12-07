/*
 * ROUND ONE question bank: 30 categories x 10 clues.
 *
 * Each category lists its clues easiest-first, TWO per dollar value:
 *   [$200, $200, $400, $400, $600, $600, $800, $800, $1000, $1000]
 * When a board is built, the game picks one of the two clues for each value.
 *
 * Each clue is: ["Clue the host reads", "Correct response", "Optional note for the host"]
 * To edit a clue, change the text between the quotes and rebuild (see README.md).
 */
window.ENVOY_BANK = window.ENVOY_BANK || {};
ENVOY_BANK.r1 = [

["Mortgage Lingo", [
  ["The original amount you borrow, and the part of each payment that actually pays the loan down.", "What is principal?"],
  ["Market value minus what you still owe on the mortgage equals this, the part of the home you truly own.", "What is equity?"],
  ["This ratio compares the loan amount to the home's value. Borrow $360,000 on a $400,000 home and it's 90%.", "What is LTV (loan-to-value)?"],
  ["The gradual payoff of a loan through scheduled payments, with more going to principal as time goes on.", "What is amortization?"],
  ["The asset that secures a loan. For a mortgage, it's the house itself.", "What is collateral?"],
  ["Slang for owing more on your mortgage than the home is worth.", "What is being underwater (negative equity)?"],
  ["A legal claim against a property that has to be paid off before the owner can deliver clear title.", "What is a lien?"],
  ["Borrowers sign this document at closing: their personal promise to repay the loan.", "What is the promissory note?", "The mortgage or deed of trust is the separate document that pledges the house as security."],
  ["In a mortgage, the borrower is the mortgagor and the lender is this.", "Who is the mortgagee?"],
  ["When refinancing a first mortgage, a HELOC lender may sign this agreement to keep its loan in second place.", "What is a subordination agreement?"]
]],

["Loan Types 101", [
  ["Not insured or guaranteed by the government, this is the most common type of home loan.", "What is a conventional loan?"],
  ["Popular with first-time buyers, this government-insured loan allows as little as 3.5% down.", "What is an FHA loan?"],
  ["Earned through military service, this loan typically requires no down payment.", "What is a VA loan?"],
  ["A loan amount above the conforming loan limit makes it this type of loan.", "What is a jumbo loan?"],
  ["This government program helps buyers in eligible rural and suburban areas buy with no down payment.", "What is a USDA loan?"],
  ["The interest rate on this type of mortgage stays the same for the entire life of the loan.", "What is a fixed-rate mortgage?"],
  ["This loan's rate is fixed for an initial period, then can change at set intervals.", "What is an adjustable-rate mortgage (ARM)?"],
  ["These loans meet Fannie Mae and Freddie Mac guidelines, including staying under the loan limit.", "What are conforming loans?"],
  ["Available to homeowners 62 and older, this loan lets them tap equity with no required monthly mortgage payment.", "What is a reverse mortgage (HECM)?"],
  ["This FHA program rolls the cost of repairs and renovations into the purchase loan.", "What is an FHA 203(k) loan?"]
]],

["FHA Facts", [
  ["FHA stands for this.", "What is the Federal Housing Administration?"],
  ["With a credit score of 580 or higher, this is the minimum FHA down payment.", "What is 3.5%?"],
  ["The FHA is part of this cabinet-level department.", "What is HUD (Housing and Urban Development)?"],
  ["FHA's version of mortgage insurance goes by this 3-letter acronym.", "What is MIP (mortgage insurance premium)?"],
  ["FHA requires the buyer to live in the home as this type of residence.", "What is a primary residence (owner-occupied)?"],
  ["The FHA was created by the National Housing Act in this Great Depression year.", "What is 1934?"],
  ["FHA's upfront mortgage insurance premium is this percentage of the base loan amount.", "What is 1.75%?", "It's usually financed into the loan rather than paid in cash."],
  ["Like VA loans, FHA loans have this feature that can let a qualified buyer take over the seller's existing loan and rate.", "What is assumability (an assumable loan)?"],
  ["Put down less than 10% on an FHA loan today and the annual MIP lasts this long.", "What is the life of the loan?", "With 10% or more down, annual MIP ends after 11 years."],
  ["FHA guidelines allow a credit score as low as this, as long as the buyer puts 10% down.", "What is 500?", "500 to 579 requires 10% down. Many lenders set higher minimums."]
]],

["VA Loans", [
  ["For a veteran with full entitlement, this is the minimum down payment on a VA loan.", "What is zero (0%)?"],
  ["The 'VA' in VA loan stands for this federal department.", "What is the Department of Veterans Affairs?"],
  ["Unlike FHA and most low-down-payment conventional loans, VA loans charge no monthly fee for this.", "What is mortgage insurance?"],
  ["A veteran proves eligibility with this document, known by the letters COE.", "What is a Certificate of Eligibility?"],
  ["Instead of mortgage insurance, most VA borrowers pay this one-time fee, which can be financed into the loan.", "What is the VA funding fee?"],
  ["Veterans who receive VA compensation for this are exempt from the funding fee.", "What is a service-connected disability?"],
  ["The VA streamline refinance goes by this acronym, often pronounced 'Earl.'", "What is an IRRRL (Interest Rate Reduction Refinance Loan)?"],
  ["Along with DTI, VA underwriting checks this amount of cash left each month after major expenses.", "What is residual income?"],
  ["The VA appraisal produces this document, abbreviated NOV.", "What is the Notice of Value?"],
  ["Since 2020, veterans with full entitlement have no county limit on this, though they still have to qualify.", "What is the loan amount (VA loan limit)?", "The Blue Water Navy Vietnam Veterans Act of 2019 removed VA loan limits for borrowers with full entitlement."]
]],

["USDA Loans", [
  ["USDA loans are backed by this federal department.", "What is the U.S. Department of Agriculture?"],
  ["Like VA loans, USDA loans can be done with this much down.", "What is zero (0%)?"],
  ["To qualify, the property must be located in one of these, as shown on the USDA eligibility map.", "What is an eligible rural area?", "Many 'rural' areas are actually suburbs. Always check the map."],
  ["USDA loans are only for this type of occupancy, not second homes or rentals.", "What is a primary residence?"],
  ["Unlike FHA or VA, USDA Guaranteed loans cap this, based on household size and county.", "What is household income?"],
  ["USDA Guaranteed loans come in only this term and rate type.", "What is a 30-year fixed?"],
  ["USDA's version of mortgage insurance is called this, with an upfront piece and an annual piece.", "What is the guarantee fee?"],
  ["USDA home loans are run by this part of USDA, abbreviated RD.", "What is Rural Development?"],
  ["For a USDA Guaranteed loan, household income generally can't exceed this percentage of the area median income.", "What is 115%?"],
  ["USDA's automated underwriting system goes by this 3-letter name.", "What is GUS (Guaranteed Underwriting System)?"]
]],

["Credit Scores", [
  ["This company's name is so common that people use it to mean 'credit score.'", "What is FICO?"],
  ["Equifax, Experian and TransUnion are the big three of these.", "What are credit bureaus?"],
  ["FICO scores range from 300 up to this number.", "What is 850?"],
  ["The biggest single factor in a FICO score, about 35%, is this.", "What is payment history?"],
  ["After pulling three scores for each borrower, mortgage lenders typically use this one.", "What is the middle score?"],
  ["The share of your credit card limits you're using. Experts suggest keeping it below 30%.", "What is credit utilization?"],
  ["Applying for a new credit card triggers this type of credit pull, which can nick your score.", "What is a hard inquiry?"],
  ["A late payment usually isn't reported to the credit bureaus until it's this many days past due.", "What is 30?"],
  ["A lender requests this quick credit report update after a borrower pays down a balance. It often takes just days.", "What is a rapid rescore?", "Only lenders can order one. Consumers can't buy it directly."],
  ["In newer FICO models, all mortgage inquiries within this many days count as one inquiry.", "What is 45?", "Older FICO versions use a 14-day window."]
]],

["Down Payments", [
  ["Putting down this percentage on a conventional loan avoids private mortgage insurance.", "What is 20%?"],
  ["Also called a 'good faith deposit,' this money shows the seller you're serious when you make an offer.", "What is earnest money?"],
  ["First-time buyers can get a conventional loan with as little as this much down.", "What is 3%?"],
  ["When a family member helps with the down payment, the lender usually requires this signed document.", "What is a gift letter?"],
  ["On a $300,000 FHA purchase, a 3.5% down payment comes to this amount.", "What is $10,500?"],
  ["Often run by state housing agencies, these programs help buyers cover the down payment.", "What is down payment assistance (DPA)?"],
  ["Lenders like down payment money to have sat in your account at least 60 days, making it this.", "What is seasoned?"],
  ["When a family member sells you a home below market value, the discount can count as your down payment through this.", "What is a gift of equity?"],
  ["First-time homebuyers can withdraw up to this lifetime amount from an IRA without the early-withdrawal penalty.", "What is $10,000?", "Income tax may still apply on traditional IRA money."],
  ["Fannie Mae's minimum down payment on a one-unit second home.", "What is 10%?"]
]],

["Closing Costs", [
  ["As a rule of thumb, closing costs often run about this percentage range of the loan amount.", "What is 2% to 5%?"],
  ["When the seller agrees to pay some of the buyer's closing costs, it's called this.", "What are seller concessions (seller credits)?"],
  ["One discount point equals this percentage of the loan amount.", "What is 1%?"],
  ["This one-time premium paid at closing protects the lender against problems with ownership.", "What is the lender's title insurance policy?"],
  ["Homeowners insurance premiums and property tax reserves paid at closing fall under this heading.", "What are prepaids?"],
  ["The lender's charge for processing and making the loan.", "What is the origination fee?"],
  ["The county charges this fee to enter the deed and mortgage into the public record.", "What is the recording fee?"],
  ["In exchange for a slightly higher rate, a lender can offer these to help cover closing costs.", "What are lender credits?"],
  ["Some states and cities charge this tax when a property changes hands.", "What is a transfer tax?"],
  ["Closing near the end of the month lowers this upfront charge, though the total interest over the loan doesn't change.", "What is prepaid (per diem) interest?"]
]],

["Getting Pre-Approved", [
  ["Of 'prequalified' and 'pre-approved,' this is the stronger one.", "What is pre-approved?"],
  ["Sellers and listing agents usually want this letter included with an offer.", "What is a pre-approval letter?"],
  ["Unlike a quick prequal, a pre-approval usually includes pulling this report.", "What is a credit report?"],
  ["Recent pay stubs plus two years of these IRS wage forms are standard pre-approval documents.", "What are W-2s?"],
  ["Lenders usually ask for the two most recent months of these to verify assets.", "What are bank statements?"],
  ["Buying a new car between pre-approval and closing can wreck this ratio.", "What is DTI (debt-to-income)?"],
  ["Fannie Mae's automated underwriting system goes by these two letters.", "What is DU (Desktop Underwriter)?"],
  ["In a 'TBD' approval, an underwriter reviews the buyer before a home is found. TBD stands for this.", "What is 'to be determined' (the property address)?"],
  ["Freddie Mac's automated underwriting system is called this, abbreviated LPA.", "What is Loan Product Advisor?"],
  ["Pre-approval letters and mortgage ads must show the loan officer's ID number from this national registry.", "What is the NMLS (Nationwide Multistate Licensing System)?"]
]],

["The Appraisal", [
  ["Ordered by the lender, an appraisal estimates this.", "What is the home's market value?"],
  ["Recently sold, similar homes nearby that the appraiser uses are nicknamed these.", "What are comps (comparables)?"],
  ["This contingency lets a buyer back out or renegotiate if the home appraises below the price.", "What is an appraisal contingency?"],
  ["Contract price $410,000, appraised value $400,000: that $10,000 difference is called this.", "What is an appraisal gap (shortfall)?"],
  ["Challenging a low appraisal with better comps is a request for this, abbreviated ROV.", "What is a reconsideration of value?"],
  ["A home inspection serves the buyer. An appraisal's main job is to protect this party.", "Who is the lender?"],
  ["For homes, appraisers rely mainly on this approach, which compares recent sales.", "What is the sales comparison approach?"],
  ["To keep appraisers independent, lenders often order through these companies, called AMCs.", "What are appraisal management companies?"],
  ["An appraisal made 'subject to' repairs needs this follow-up visit to confirm the work was done.", "What is a final inspection (completion report, Form 1004D)?"],
  ["In appraisal-speak, GLA stands for this, which generally doesn't include basements.", "What is gross living area?"]
]],

["Title & Escrow", [
  ["This search confirms the seller really owns the property and turns up any liens.", "What is a title search?"],
  ["A neutral third party holding money and documents until closing is called this.", "What is escrow?"],
  ["Optional in many areas, this policy protects the buyer's ownership.", "What is an owner's title insurance policy?"],
  ["This legal document transfers ownership from the seller to the buyer.", "What is a deed?"],
  ["Homeowners insurance covers future events. Title insurance covers problems from this period.", "What is the past?"],
  ["A utility company's right to run lines across part of your property is called this.", "What is an easement?"],
  ["A fence or driveway that crosses onto a neighbor's land is called this.", "What is an encroachment?"],
  ["The record of a property's ownership, passed from one owner to the next.", "What is the chain of title?"],
  ["This deed transfers whatever interest the grantor has, with no warranties at all.", "What is a quitclaim deed?"],
  ["Before closing, the title company issues this document listing requirements and exceptions for the policy.", "What is a title commitment (preliminary title report)?"]
]],

["Interest Rates", [
  ["This type of rate never changes for the life of the loan.", "What is a fixed rate?"],
  ["Guaranteeing a rate for a set number of days is called this.", "What is a rate lock?"],
  ["As a general rule, a higher credit score earns this.", "What is a lower interest rate (better pricing)?"],
  ["Paying these at closing can 'buy down' your interest rate.", "What are discount points?"],
  ["Mortgage rates tend to follow the yield on this government bond more closely than the Fed's rate.", "What is the 10-year Treasury?"],
  ["One one-hundredth of a percentage point is called this.", "What is a basis point?"],
  ["Freddie Mac releases its benchmark weekly mortgage rate survey on this day of the week.", "What is Thursday?"],
  ["Rates are usually lower on this common loan term than on a 30-year.", "What is a 15-year?"],
  ["In January 2021, Freddie Mac's average 30-year fixed rate hit a record low of about this.", "What is 2.65%?", "Accept anything close to 2.65%."],
  ["In October 1981, the average 30-year fixed rate hit its all-time high, closest to this whole number.", "What is 18% (18.63%)?", "Accept 18% to 19%."]
]],

["Mortgage Insurance", [
  ["On a conventional loan, this coverage is usually required with less than 20% down.", "What is PMI (private mortgage insurance)?"],
  ["Mortgage insurance protects this party, not the borrower.", "Who is the lender?"],
  ["On most conventional loans, the borrower can ask to cancel PMI when the balance hits this percentage of the original value.", "What is 80%?"],
  ["FHA's mortgage insurance is called this.", "What is MIP (mortgage insurance premium)?"],
  ["By federal law, PMI on most conventional loans ends automatically at this loan-to-value.", "What is 78%?", "That's based on the original value and the original payment schedule."],
  ["In this setup, the lender pays for mortgage insurance in exchange for a higher interest rate.", "What is lender-paid mortgage insurance (LPMI)?"],
  ["An 80/10/10 loan structure, used to avoid PMI, is often nicknamed this kind of loan.", "What is a piggyback loan?"],
  ["The two biggest factors in PMI pricing are the down payment and this.", "What is the credit score?"],
  ["This 1998 federal law set the rules for canceling PMI.", "What is the Homeowners Protection Act?"],
  ["Paying all of the mortgage insurance up front at closing, instead of monthly, is called this.", "What is single-premium mortgage insurance?"]
]],

["First-Time Buyers", [
  ["This should usually be a first-time buyer's first step, before touring homes.", "What is getting pre-approved?"],
  ["Often required by first-time buyer programs, these classes walk buyers through the process.", "What is homebuyer education?"],
  ["By HUD's definition, you're a first-time buyer if you haven't owned a home in this many years.", "What is 3?"],
  ["Fannie Mae's low-down-payment program for lower-income buyers.", "What is HomeReady?"],
  ["Freddie Mac's counterpart to HomeReady.", "What is Home Possible?"],
  ["Buying a duplex, living in one unit and renting out the other is nicknamed this.", "What is house hacking?"],
  ["This tax credit, abbreviated MCC, lets eligible buyers claim part of their mortgage interest each year.", "What is a Mortgage Credit Certificate?"],
  ["HomeReady and Home Possible income limits are generally this percentage of area median income.", "What is 80%?"],
  ["These state-chartered agencies, abbreviated HFAs, often run first-time buyer and down payment programs.", "What are housing finance agencies?"],
  ["HUD's Good Neighbor Next Door program offers teachers, police officers, firefighters and EMTs this discount off a HUD home's list price.", "What is 50%?", "Buyers must agree to live in the home for 3 years."]
]],

["Home Inspections", [
  ["An appraisal looks at value. A home inspection looks for these.", "What are defects (problems with the home's condition)?"],
  ["The inspector checks the roof, foundation, plumbing, electrical and this heating and cooling system.", "What is HVAC?"],
  ["This colorless, odorless radioactive gas is a common add-on test.", "What is radon?"],
  ["After the inspection, the buyer may send the seller this.", "What is a repair request (repair addendum)?"],
  ["WDO inspections look for these, including termites.", "What are wood-destroying organisms (insects)?"],
  ["Homes built before this year require a lead-based paint disclosure.", "What is 1978?"],
  ["Required near water, these outlets cut power to prevent shocks.", "What are GFCI (ground-fault circuit interrupter) outlets?"],
  ["Running a camera through the main drain line to look for cracks or roots is called this.", "What is a sewer scope?"],
  ["Found in homes from about the early 1900s to the 1940s, this old wiring uses ceramic knobs and tubes.", "What is knob-and-tube wiring?"],
  ["The EPA recommends fixing a home's radon at or above this level, in picocuries per liter.", "What is 4?"]
]],

["Contracts & Contingencies", [
  ["This clause lets the buyer cancel if they can't get their loan.", "What is a financing (mortgage) contingency?"],
  ["A seller's response to an offer that changes some of the terms.", "What is a counteroffer?"],
  ["This clause automatically raises an offer above competing bids, up to a cap.", "What is an escalation clause?"],
  ["A document added to a contract to change or add terms.", "What is an addendum (amendment)?"],
  ["When the seller stays in the home after closing and pays rent, it's called this.", "What is a leaseback (rent-back)?"],
  ["This contingency makes the purchase depend on the buyer selling their current home.", "What is a home sale contingency?"],
  ["Paired with a home sale contingency, this clause lets the seller keep marketing and take a better offer.", "What is a kick-out clause?"],
  ["This phrase in a contract means the deadlines are strict.", "What is 'time is of the essence'?"],
  ["Under this legal rule, contracts to sell real estate must be in writing.", "What is the statute of frauds?"],
  ["A court order forcing a party to go through with the sale as agreed is called this.", "What is specific performance?"]
]],

["Homeowners Insurance", [
  ["Lenders require this coverage, also called hazard insurance.", "What is homeowners insurance?"],
  ["A standard homeowners policy does not cover this water disaster.", "What is a flood?"],
  ["The amount you pay out of pocket before insurance kicks in.", "What is the deductible?"],
  ["Condo owners buy this policy form, which covers 'walls-in.'", "What is an HO-6?"],
  ["The most common homeowners policy form for single-family homes.", "What is an HO-3?"],
  ["Most flood insurance comes from this federal program, abbreviated NFIP.", "What is the National Flood Insurance Program?"],
  ["Coverage that pays to rebuild with new materials, instead of paying the depreciated value, is called this.", "What is replacement cost coverage?"],
  ["On federally backed loans, flood insurance is required in these high-risk zones, abbreviated SFHA.", "What is a Special Flood Hazard Area?"],
  ["This report, abbreviated CLUE, shows a property's insurance claims history.", "What is the Comprehensive Loss Underwriting Exchange?"],
  ["If a homeowner lets their policy lapse, the servicer may buy this expensive coverage for them.", "What is force-placed (lender-placed) insurance?"]
]],

["Property Taxes", [
  ["Property taxes are based on this value, set by the local government.", "What is the assessed value?"],
  ["Many lenders collect property taxes monthly and pay the bill from this account.", "What is an escrow account?"],
  ["This exemption lowers the taxes on your primary residence.", "What is the homestead exemption?"],
  ["Splitting the property tax bill between buyer and seller at closing, based on the date, is called this.", "What is proration?"],
  ["If you think your assessment is too high, you can file this.", "What is a property tax appeal (protest)?"],
  ["Property taxes are this Latin type of tax, meaning 'according to value.'", "What is ad valorem?"],
  ["The first tax bill on a brand-new home may be low because it reflects only this.", "What is the land (lot) value?", "Budget for a jump once the house is assessed."],
  ["One of these equals $1 of tax for every $1,000 of assessed value.", "What is a mill?"],
  ["California's 1978 Proposition 13 limits yearly increases in assessed value to this percentage.", "What is 2%?"],
  ["Unpaid property taxes create a lien that usually ranks ahead of this, which is one reason lenders escrow.", "What is the mortgage (first lien)?"]
]],

["Alphabet Soup", [
  ["PITI stands for principal, interest, taxes and this.", "What is insurance?"],
  ["MLS stands for this.", "What is the Multiple Listing Service?"],
  ["HOA stands for this.", "What is a homeowners association?"],
  ["APR stands for this.", "What is annual percentage rate?"],
  ["HELOC stands for this.", "What is a home equity line of credit?"],
  ["FSBO stands for this.", "What is For Sale By Owner?"],
  ["REO, used for bank-owned homes after a foreclosure, stands for this.", "What is real estate owned?"],
  ["CTC, the words every buyer wants to hear, stands for this.", "What is clear to close?"],
  ["CLTV stands for this.", "What is combined loan-to-value?"],
  ["PUD stands for this.", "What is a planned unit development?"]
]],

["Closing Day", [
  ["Shortly before closing, buyers usually take this last look at the property.", "What is the final walk-through?"],
  ["Bring this kind of government-issued ID to closing.", "What is a photo ID (driver's license or passport)?"],
  ["Received at least 3 business days before closing, this 5-page form shows the final loan terms and costs.", "What is the Closing Disclosure?"],
  ["Before wiring money, buyers should always confirm the instructions this way.", "What is calling the title company at a phone number you already know is real?", "Never use a phone number from the email that has the wiring instructions."],
  ["This official witnesses signatures and stamps documents at closing.", "Who is the notary (public)?"],
  ["Cash to close is usually paid by wire or by this type of check.", "What is a cashier's check?"],
  ["This document pledges the home as security for the loan. In many states, a deed of trust is used instead.", "What is the mortgage (security instrument)?"],
  ["The moment the lender releases the loan money is called this.", "What is funding?"],
  ["When refinancing a primary residence, borrowers get this many business days to cancel after signing.", "What is 3 (the right of rescission)?", "This right doesn't apply to purchase loans."],
  ["Abbreviated RON, this lets documents be notarized over a live video call.", "What is remote online notarization?"]
]],

["Home Styles", [
  ["This long, low, one-story style boomed after World War II.", "What is a ranch?"],
  ["Named for a British queen's era, these ornate homes have turrets and gingerbread trim.", "What is a Victorian?"],
  ["Steep roof, dormers and a central chimney: this cozy New England style.", "What is a Cape Cod?"],
  ["Shaped like a triangle, this home's roof reaches nearly to the ground.", "What is an A-frame?"],
  ["A low-pitched roof, exposed rafters and tapered porch columns define this style.", "What is a Craftsman (bungalow)?"],
  ["Decorative half-timbering and steep gables mark this English-inspired style.", "What is a Tudor?"],
  ["This roof, with two slopes on each side, gives Dutch Colonials their barn-like look.", "What is a gambrel roof?"],
  ["Common in New Orleans, this narrow home has its rooms lined up one behind another.", "What is a shotgun house?"],
  ["Frank Lloyd Wright pioneered this style, known for strong horizontal lines.", "What is the Prairie style?"],
  ["Two stories in front and a long sloping roof in back: this colonial style is named after a kitchen container.", "What is a saltbox?"]
]],

["Debt-to-Income", [
  ["DTI compares monthly debts to this kind of monthly income.", "What is gross (before-tax) income?"],
  ["Which counts in DTI: a car payment or a cell phone bill?", "What is a car payment?"],
  ["$2,000 in monthly debts on $5,000 in monthly income gives this DTI.", "What is 40%?"],
  ["This ratio, which counts only the housing payment, is also called the front-end ratio.", "What is the housing ratio?"],
  ["This rule of thumb says to keep housing at 28% and total debt at 36% of income.", "What is the 28/36 rule?"],
  ["The ratio that includes the housing payment plus all other monthly debts is called this.", "What is the back-end (total) ratio?"],
  ["A buyer earning $72,000 a year has this gross monthly income for DTI.", "What is $6,000?"],
  ["Co-signing someone else's car loan usually adds that payment to this, even if you never pay it.", "What is your DTI?", "It can often be left out if you document 12 months of payments made by the other person."],
  ["On conventional loans, installment debts with this many payments or fewer left can often be left out of DTI.", "What is 10?"],
  ["When a student loan shows a $0 payment, FHA counts this percentage of the balance as the monthly payment.", "What is 0.5%?"]
]],

["Refinancing", [
  ["Taking out extra money from your equity when you refinance is called this.", "What is a cash-out refinance?"],
  ["Refinancing just to get a lower rate or change the term is called this.", "What is a rate-and-term refinance?"],
  ["Closing costs divided by monthly savings gives you this.", "What is the break-even point?"],
  ["FHA and VA offer this type of refinance with less paperwork, often without an appraisal.", "What is a streamline refinance?"],
  ["$3,000 in costs and $150 a month in savings: you break even in this many months.", "What is 20?"],
  ["Refinancing from an FHA loan into a conventional loan can get rid of this.", "What is MIP (FHA mortgage insurance)?"],
  ["On a conventional cash-out refinance of a primary home, the maximum LTV is generally this.", "What is 80%?"],
  ["Making a large principal payment and having the lender recalculate the payment, keeping the same rate, is called this.", "What is a recast?"],
  ["VA streamlines and many state rules require proof that a refinance actually helps the borrower, known as this.", "What is a net tangible benefit?"],
  ["FHA streamlines and VA IRRRLs generally require this many days since the first payment on the current loan.", "What is 210?"]
]],

["The Monthly Payment", [
  ["The 'P&I' part of a mortgage payment stands for these two words.", "What are principal and interest?"],
  ["A 30-year mortgage has this many monthly payments.", "What is 360?"],
  ["Mortgage interest is paid this way, meaning each payment covers the month before.", "What is in arrears?"],
  ["Even with a fixed rate, the monthly payment can go up when these two escrowed costs rise.", "What are property taxes and homeowners insurance?"],
  ["Paying half your payment every two weeks adds up to this many full payments a year.", "What is 13?"],
  ["Early in the loan, most of each payment goes toward this.", "What is interest?"],
  ["Most servicers allow this many days after the due date before charging a late fee.", "What is 15?"],
  ["HOA dues usually aren't part of the mortgage payment, but lenders still count them here.", "What is DTI (qualifying)?"],
  ["The monthly principal and interest on a $200,000, 30-year loan at 6% is closest to this amount.", "What is $1,200?", "It's $1,199.10 exactly."],
  ["On a $300,000 loan at 6%, this much of the first payment goes to interest.", "What is $1,500?", "$300,000 x 6% / 12 months."]
]],

["Condos & HOAs", [
  ["Condo owners pay these every month for shared upkeep.", "What are HOA dues?"],
  ["Condo owners typically own the inside of their unit and share ownership of these.", "What are the common elements (common areas)?"],
  ["An HOA's governing rules are known as CC&Rs, which stands for this.", "What are covenants, conditions and restrictions?"],
  ["A one-time charge to owners for a big project, like a new roof.", "What is a special assessment?"],
  ["Money an HOA sets aside for future repairs.", "What is the reserve fund?"],
  ["A condo project that meets Fannie Mae and Freddie Mac guidelines is called this.", "What is warrantable?"],
  ["The HOA carries this insurance policy on the building and common areas.", "What is the master policy?"],
  ["Balconies and assigned parking spaces that only one owner uses are this kind of common element.", "What are limited common elements?"],
  ["Fannie Mae generally wants a condo budget to set aside at least this percentage for reserves.", "What is 10%?"],
  ["The 2021 collapse of Champlain Towers South, in this Florida town, led to stricter condo reviews nationwide.", "What is Surfside?"]
]],

["Gift Funds & Savings", [
  ["This signed document confirms that money from a relative doesn't have to be paid back.", "What is a gift letter?"],
  ["Lenders typically look at this many months of bank statements.", "What is two?"],
  ["Money left over after closing to cover future payments is called this.", "What are reserves?"],
  ["A large deposit on a bank statement that can't be explained has to be this.", "What is sourced (documented)?"],
  ["Lenders want to see every one of these in a bank statement, even the blank ones.", "What are the pages?"],
  ["Borrowing against this workplace retirement account is an acceptable source of down payment.", "What is a 401(k)?"],
  ["Gift money generally can't come from these people, who have a financial stake in the sale.", "Who are interested parties (the seller, builder or agent)?"],
  ["Selling your current home first? Lenders verify those proceeds with this document.", "What is the closing (settlement) statement?"],
  ["Fannie Mae defines a 'large deposit' as one that exceeds this percentage of total monthly qualifying income.", "What is 50%?"],
  ["If a gift goes over the IRS annual exclusion, this person, not the buyer, may need to file a gift tax return.", "Who is the donor (the person giving the gift)?"]
]],

["Rate Locks", [
  ["Choosing not to lock yet, betting that rates will drop, is called this.", "What is floating?"],
  ["Common lock periods include 30, 45 and this many days.", "What is 60?"],
  ["Generally, the longer the lock, the higher this goes.", "What is the cost (price) of the lock?"],
  ["Keeping a lock alive past its expiration usually means paying this.", "What is an extension fee?"],
  ["This lock option lets you grab a lower rate if the market improves after you lock.", "What is a float-down?"],
  ["Lenders usually need this before they'll lock a purchase loan.", "What is a property address (an accepted contract)?"],
  ["Lenders publish these lists of rates and prices every day.", "What are rate sheets?"],
  ["When the market moves during the day and the lender changes its pricing, it's called this.", "What is a reprice?"],
  ["For new construction that won't close for months, buyers may use this kind of lock.", "What is an extended (long-term) lock?"],
  ["If a lock expires and the loan has to be relocked, many lenders use this 'worst-case' pricing rule.", "What is the worse of the original price or the current market price?"]
]],

["Famous Homes", [
  ["Its address is 1600 Pennsylvania Avenue.", "What is the White House?"],
  ["Elvis Presley's mansion in Memphis.", "What is Graceland?"],
  ["George Washington's estate in Virginia, on the Potomac River.", "What is Mount Vernon?"],
  ["Thomas Jefferson's home near Charlottesville, Virginia.", "What is Monticello?"],
  ["Frank Lloyd Wright built this Pennsylvania home over a waterfall.", "What is Fallingwater?"],
  ["The British monarch's official home in London.", "What is Buckingham Palace?"],
  ["William Randolph Hearst's famous castle overlooks the coast in this California town.", "What is San Simeon?"],
  ["With stairs that lead nowhere, this San Jose mansion was built nonstop for decades by Sarah Winchester.", "What is the Winchester Mystery House?"],
  ["America's largest privately owned home, in Asheville, North Carolina.", "What is the Biltmore (Estate)?"],
  ["In 1957, Elvis bought Graceland for about this much.", "What is $102,500?", "Accept anything around $100,000."]
]],

["Mortgage Math", [
  ["20% down on a $350,000 home comes to this.", "What is $70,000?"],
  ["A 15-year mortgage has this many monthly payments.", "What is 180?"],
  ["One point on a $400,000 loan costs this much.", "What is $4,000?"],
  ["A $270,000 loan on a $300,000 home gives this LTV.", "What is 90%?"],
  ["Annual property taxes of $6,000 add this much to the monthly escrow payment.", "What is $500?"],
  ["Twenty-five basis points equals this percentage.", "What is 0.25% (a quarter point)?"],
  ["A 3% seller concession on a $250,000 price equals this.", "What is $7,500?"],
  ["A 2,000-square-foot home that sells for $450,000 sold for this price per square foot.", "What is $225?"],
  ["Payments of $1,500 a month for 30 years add up to this total.", "What is $540,000?"],
  ["$4,500 in points that save $75 a month take this many years to break even.", "What is 5?", "$4,500 / $75 = 60 months."]
]],

["The Homebuying Timeline", [
  ["A typical financed purchase takes roughly this long from contract to closing.", "What is 30 to 45 days?"],
  ["Once an offer is accepted, the listing's status usually changes to 'under contract' or this.", "What is pending?"],
  ["The lender must send this 3-page form within 3 business days of a loan application.", "What is the Loan Estimate?"],
  ["Ordered by the lender after the contract is signed, this valuation usually happens in the first couple of weeks.", "What is the appraisal?"],
  ["Since August 2024, NAR rules require this signed agreement before an MLS agent tours homes with a buyer.", "What is a written buyer agreement (buyer representation agreement)?"],
  ["Right after the contract is signed, buyers check out the property during this short window, often 7 to 10 days.", "What is the inspection (due diligence or option) period?"],
  ["The underwriter's list of items still needed before final approval.", "What are conditions?"],
  ["Lenders confirm this by phone again shortly before closing, often within 10 business days.", "What is employment (verbal verification of employment)?"],
  ["If the APR goes up beyond tolerance after the Closing Disclosure goes out, it restarts this.", "What is the 3-business-day waiting period?"],
  ["After closing, the deed goes to this county office to become public record.", "What is the county recorder's (clerk's) office?"]
]]

];

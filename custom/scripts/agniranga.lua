--Agniranga: helpers shared by every card in the archetype
if not Agniranga then
	Agniranga={}
end
SET_AGNIRANGA=0xfa0
SET_AGNIRANGA_PAWN=0x1fa0
CARD_AGNIRANGA_RAJA=912000001
CARD_AGNIRANGA_RANI=912000006
CARD_AGNIRANGA_MAHARANI=912000007
CARD_AGNIRANGA_RATHA=912000010

--"also you cannot Special Summon from the Extra Deck for the rest of this turn, except Synchro Monsters"
function Agniranga.SynchroLock(e,tp)
	local e1=Effect.CreateEffect(e:GetHandler())
	e1:SetType(EFFECT_TYPE_FIELD)
	e1:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
	e1:SetCode(EFFECT_CANNOT_SPECIAL_SUMMON)
	e1:SetTargetRange(1,0)
	e1:SetTarget(function(_,c) return c:IsLocation(LOCATION_EXTRA) and not c:IsType(TYPE_SYNCHRO) end)
	e1:SetReset(RESET_PHASE|PHASE_END)
	Duel.RegisterEffect(e1,tp)
	aux.addTempLizardCheck(e:GetHandler(),tp,function(_,c) return not c:IsOriginalType(TYPE_SYNCHRO) end)
end

--"Only this card's owner can use it as material for a Fusion, Synchro, Xyz, or Link Summon"
function Agniranga.AddOwnerMaterialLimit(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetProperty(EFFECT_FLAG_CANNOT_DISABLE|EFFECT_FLAG_UNCOPYABLE)
	e1:SetCode(EFFECT_CANNOT_BE_MATERIAL)
	e1:SetValue(function(e,sc,sumtype,tp)
		if not sc then return false end
		local p=tp or sc:GetControler()
		return p~=e:GetHandler():GetOwner()
	end)
	c:RegisterEffect(e1)
end

--"If this card is sent from your opponent's Spell & Trap Zone to the GY"
function Agniranga.FinishCondition(e,tp)
	local c=e:GetHandler()
	return c:IsPreviousLocation(LOCATION_SZONE) and c:IsPreviousControler(1-c:GetOwner())
end

--A face-up "Agniranga Pawn" owned by tp
function Agniranga.IsOwnPawn(c,tp)
	return c:IsFaceup() and c:IsSetCard(SET_AGNIRANGA_PAWN) and c:GetOwner()==tp
end
function Agniranga.IsOwnPawnMonster(c,tp)
	return Agniranga.IsOwnPawn(c,tp) and c:IsLocation(LOCATION_MZONE)
end

--Turn a card that was just moved to a Spell & Trap Zone into a Continuous Spell
function Agniranga.TreatAsContinuousSpell(e,tc)
	local e1=Effect.CreateEffect(e:GetHandler())
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetProperty(EFFECT_FLAG_CANNOT_DISABLE)
	e1:SetCode(EFFECT_CHANGE_TYPE)
	e1:SetValue(TYPE_SPELL|TYPE_CONTINUOUS)
	e1:SetReset(RESET_EVENT|(RESETS_STANDARD&~RESET_TURN_SET))
	tc:RegisterEffect(e1)
end

--Step 2 of the walk: their Monster Zone -> their Spell & Trap Zone in the same column, capturing what is there
function Agniranga.CanStepBack(c,tp)
	return Agniranga.IsOwnPawnMonster(c,tp) and c:IsControler(1-tp) and c:GetSequence()<5
end
function Agniranga.StepBack(e,tp,tc)
	if not Agniranga.CanStepBack(tc,tp) or tc:IsImmuneToEffect(e) then return false end
	local seq=tc:GetSequence()
	local dc=Duel.GetFieldCard(1-tp,LOCATION_SZONE,seq)
	if dc then Duel.Destroy(dc,REASON_EFFECT) end
	if not Duel.CheckLocation(1-tp,LOCATION_SZONE,seq) then return false end
	if Duel.MoveToField(tc,tp,1-tp,LOCATION_SZONE,POS_FACEUP,true,1<<seq) then
		Agniranga.TreatAsContinuousSpell(e,tc)
		return true
	end
	return false
end

--The Knight's jump: any Pawn monster you own -> an unoccupied zone in their back row
function Agniranga.JumpTarget(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	if chkc then return chkc:IsLocation(LOCATION_MZONE) and Agniranga.IsOwnPawnMonster(chkc,tp) end
	if chk==0 then return Duel.GetLocationCount(1-tp,LOCATION_SZONE,tp)>0
		and Duel.IsExistingTarget(Agniranga.IsOwnPawnMonster,tp,LOCATION_MZONE,LOCATION_MZONE,1,nil,tp) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TARGET)
	Duel.SelectTarget(tp,Agniranga.IsOwnPawnMonster,tp,LOCATION_MZONE,LOCATION_MZONE,1,1,nil,tp)
end
function Agniranga.JumpOperation(e,tp,eg,ep,ev,re,r,rp)
	local tc=Duel.GetFirstTarget()
	if not (tc:IsRelateToEffect(e) and Agniranga.IsOwnPawnMonster(tc,tp)) or tc:IsImmuneToEffect(e) then return end
	if Duel.GetLocationCount(1-tp,LOCATION_SZONE,tp)<=0 then return end
	if Duel.MoveToField(tc,tp,1-tp,LOCATION_SZONE,POS_FACEUP,true) then
		Agniranga.TreatAsContinuousSpell(e,tc)
	end
end

--Ashva's capturing jump: any Pawn monster you own -> a Spell & Trap Zone of your choice in their back row,
--destroying the card already there
function Agniranga.CaptureJumpTarget(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	if chkc then return chkc:IsLocation(LOCATION_MZONE) and Agniranga.IsOwnPawnMonster(chkc,tp) end
	if chk==0 then return Duel.IsExistingTarget(Agniranga.IsOwnPawnMonster,tp,LOCATION_MZONE,LOCATION_MZONE,1,nil,tp) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TARGET)
	Duel.SelectTarget(tp,Agniranga.IsOwnPawnMonster,tp,LOCATION_MZONE,LOCATION_MZONE,1,1,nil,tp)
	Duel.SetPossibleOperationInfo(0,CATEGORY_DESTROY,nil,1,1-tp,LOCATION_SZONE)
end
function Agniranga.CaptureJumpOperation(e,tp,eg,ep,ev,re,r,rp)
	local tc=Duel.GetFirstTarget()
	if not (tc:IsRelateToEffect(e) and Agniranga.IsOwnPawnMonster(tc,tp)) or tc:IsImmuneToEffect(e) then return end
	--only their Spell & Trap Zones 1-5 can be chosen, empty or not
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TOFIELD)
	local zone=Duel.SelectFieldZone(tp,1,0,LOCATION_SZONE,0xe0ffffff)
	local seq
	for i=0,4 do if zone&(1<<(24+i))~=0 then seq=i end end
	if not seq then return end
	local dc=Duel.GetFieldCard(1-tp,LOCATION_SZONE,seq)
	if dc then Duel.Destroy(dc,REASON_EFFECT) end
	if not Duel.CheckLocation(1-tp,LOCATION_SZONE,seq) then return end
	if Duel.MoveToField(tc,tp,1-tp,LOCATION_SZONE,POS_FACEUP,true,1<<seq) then
		Agniranga.TreatAsContinuousSpell(e,tc)
	end
end

--Send a Pawn from their back row to the GY as a cost
function Agniranga.BackRowPawnCostFilter(c,tp)
	return Agniranga.IsOwnPawn(c,tp) and c:IsAbleToGraveAsCost()
end
function Agniranga.PromotionCost(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.IsExistingMatchingCard(Agniranga.BackRowPawnCostFilter,tp,0,LOCATION_SZONE,1,nil,tp) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TOGRAVE)
	local g=Duel.SelectMatchingCard(tp,Agniranga.BackRowPawnCostFilter,tp,0,LOCATION_SZONE,1,1,nil,tp)
	Duel.SendtoGrave(g,REASON_COST)
end

--Register the same trigger for Normal and Special Summons
function Agniranga.AddSummonTrigger(c,e1)
	e1:SetCode(EVENT_SUMMON_SUCCESS)
	c:RegisterEffect(e1)
	local e2=e1:Clone()
	e2:SetCode(EVENT_SPSUMMON_SUCCESS)
	c:RegisterEffect(e2)
end
--"You can Special Summon this card from your hand, also you cannot Special Summon from the Extra Deck..., except Synchro Monsters"
function Agniranga.AddSelfSummon(c,id,condition)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON)
	e1:SetType(EFFECT_TYPE_IGNITION)
	e1:SetRange(LOCATION_HAND)
	e1:SetCountLimit(1,{id,0})
	e1:SetCondition(condition)
	e1:SetTarget(function(e,tp,eg,ep,ev,re,r,rp,chk)
		if chk==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0
			and e:GetHandler():IsCanBeSpecialSummoned(e,0,tp,false,false) end
		Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,e:GetHandler(),1,tp,0)
	end)
	e1:SetOperation(function(e,tp)
		if e:GetHandler():IsRelateToEffect(e) then
			Duel.SpecialSummon(e:GetHandler(),0,tp,tp,false,false,POS_FACEUP)
		end
		Agniranga.SynchroLock(e,tp)
	end)
	c:RegisterEffect(e1)
end

--"If this card is sent to the GY as Synchro Material: ..."
function Agniranga.AddSynchroMaterialTrigger(c,id,n,category,target,operation)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,n))
	e1:SetCategory(category)
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e1:SetProperty(EFFECT_FLAG_DELAY)
	e1:SetCode(EVENT_BE_MATERIAL)
	e1:SetCountLimit(1,{id,n})
	e1:SetCondition(function(e,tp,eg,ep,ev,re,r) return e:GetHandler():IsLocation(LOCATION_GRAVE) and r==REASON_SYNCHRO end)
	e1:SetTarget(target)
	e1:SetOperation(operation)
	c:RegisterEffect(e1)
	return e1
end
--"If this card is Synchro Summoned: ..."
function Agniranga.SynchroSummonedCondition(e)
	return e:GetHandler():IsSummonType(SUMMON_TYPE_SYNCHRO)
end
--A "Agniranga Pawn" monster that can be Special Summoned to your field
function Agniranga.PawnSummonFilter(c,e,tp)
	return c:IsSetCard(SET_AGNIRANGA_PAWN) and c:IsMonster() and c:IsCanBeSpecialSummoned(e,0,tp,false,false)
end

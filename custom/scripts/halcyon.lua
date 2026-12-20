--Halcyon: helpers shared by every card in the archetype
if not Halcyon then
	Halcyon={}
end
SET_HALCYON=0xfa2
CARD_HALCYON_HERALD=912000201

function Halcyon.IsKnight(c)
	return c:IsFaceup() and c:IsSetCard(SET_HALCYON) and c:IsMonster()
end
function Halcyon.ControlKnight(tp)
	return Duel.IsExistingMatchingCard(Halcyon.IsKnight,tp,LOCATION_MZONE,0,1,nil)
end
--"You cannot Special Summon from the Extra Deck, except Xyz or Synchro Monsters, the turn you activate an effect of" this card
function Halcyon.ExtraLock(e,tp)
	local c=e:GetHandler()
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(CARD_HALCYON_HERALD,3))
	e1:SetType(EFFECT_TYPE_FIELD)
	e1:SetProperty(EFFECT_FLAG_PLAYER_TARGET+EFFECT_FLAG_CLIENT_HINT)
	e1:SetCode(EFFECT_CANNOT_SPECIAL_SUMMON)
	e1:SetTargetRange(1,0)
	e1:SetTarget(function(_,sc) return sc:IsLocation(LOCATION_EXTRA) and not sc:IsType(TYPE_XYZ|TYPE_SYNCHRO) end)
	e1:SetReset(RESET_PHASE|PHASE_END)
	Duel.RegisterEffect(e1,tp)
	aux.addTempLizardCheck(c,tp,function(_,sc) return not sc:IsOriginalType(TYPE_XYZ|TYPE_SYNCHRO) end)
end
--Wraps a target function so activating the effect applies the lock
function Halcyon.Locked(target)
	return function(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
		if chk==0 then return target(e,tp,eg,ep,ev,re,r,rp,0,chkc) end
		target(e,tp,eg,ep,ev,re,r,rp,1,chkc)
		Halcyon.ExtraLock(e,tp)
	end
end
--"You can Special Summon this card from your hand" while condition holds
function Halcyon.AddSelfSummon(c,id,condition,locked)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON)
	e1:SetType(EFFECT_TYPE_IGNITION)
	e1:SetRange(LOCATION_HAND)
	e1:SetCountLimit(1,{id,0})
	e1:SetCondition(condition)
	e1:SetTarget(locked==false and Halcyon.SelfSummonTarget or Halcyon.Locked(Halcyon.SelfSummonTarget))
	e1:SetOperation(Halcyon.SelfSummonOperation)
	c:RegisterEffect(e1)
	return e1
end
function Halcyon.SelfSummonTarget(e,tp,eg,ep,ev,re,r,rp,chk)
	local c=e:GetHandler()
	if chk==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0 and c:IsCanBeSpecialSummoned(e,0,tp,false,false) end
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,c,1,0,0)
end
function Halcyon.SelfSummonOperation(e,tp)
	local c=e:GetHandler()
	if c:IsRelateToEffect(e) then Duel.SpecialSummon(c,0,tp,tp,false,false,POS_FACEUP) end
end
--"If this card is Normal or Special Summoned: You can ..."
function Halcyon.AddSummonTrigger(c,id,n,category,target,operation)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,n))
	e1:SetCategory(category)
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e1:SetProperty(EFFECT_FLAG_DELAY)
	e1:SetCode(EVENT_SUMMON_SUCCESS)
	e1:SetCountLimit(1,{id,n})
	e1:SetTarget(target)
	e1:SetOperation(operation)
	c:RegisterEffect(e1)
	local e2=e1:Clone()
	e2:SetCode(EVENT_SPSUMMON_SUCCESS)
	c:RegisterEffect(e2)
end
--"If this card is used as material for the Synchro or Xyz Summon of a "Halcyon" monster: You can ..."
function Halcyon.AddMaterialTrigger(c,id,n,category,target,operation)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,n))
	e1:SetCategory(category)
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e1:SetProperty(EFFECT_FLAG_DELAY)
	e1:SetCode(EVENT_BE_MATERIAL)
	e1:SetCountLimit(1,{id,n})
	e1:SetCondition(function(e,tp,eg,ep,ev,re,r)
		local rc=e:GetHandler():GetReasonCard()
		return r&(REASON_SYNCHRO|REASON_XYZ)~=0 and rc and rc:IsSetCard(SET_HALCYON)
	end)
	e1:SetTarget(target)
	e1:SetOperation(operation)
	c:RegisterEffect(e1)
	return e1
end
--"If this card is Xyz/Synchro Summoned: You can ..."
function Halcyon.AddSummonedTrigger(c,id,n,sumtype,category,target,operation)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,n))
	e1:SetCategory(category)
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e1:SetProperty(EFFECT_FLAG_DELAY)
	e1:SetCode(EVENT_SPSUMMON_SUCCESS)
	e1:SetCountLimit(1,{id,n})
	e1:SetCondition(function(e) return e:GetHandler():IsSummonType(sumtype) end)
	e1:SetTarget(target)
	e1:SetOperation(operation)
	c:RegisterEffect(e1)
	return e1
end
--Search
function Halcyon.SearchTarget(filter,loc)
	return function(e,tp,eg,ep,ev,re,r,rp,chk)
		if chk==0 then return Duel.IsExistingMatchingCard(filter,tp,loc or LOCATION_DECK,0,1,nil,e,tp) end
		Duel.SetOperationInfo(0,CATEGORY_TOHAND,nil,1,tp,loc or LOCATION_DECK)
	end
end
function Halcyon.SearchOperation(filter,loc)
	return function(e,tp)
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_ATOHAND)
		local g=Duel.SelectMatchingCard(tp,aux.NecroValleyFilter(filter),tp,loc or LOCATION_DECK,0,1,1,nil,e,tp)
		if #g>0 then
			Duel.SendtoHand(g,nil,REASON_EFFECT)
			Duel.ConfirmCards(1-tp,g)
		end
	end
end
--Special Summon a Level 5 "Halcyon" monster from somewhere
function Halcyon.Level5(except)
	return function(c,e,tp)
		return c:IsSetCard(SET_HALCYON) and c:IsLevel(5) and not (except and c:IsCode(except)) and c:IsCanBeSpecialSummoned(e,0,tp,false,false,POS_FACEUP_DEFENSE)
	end
end
function Halcyon.SummonTarget(filter,loc)
	return function(e,tp,eg,ep,ev,re,r,rp,chk)
		if chk==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0 and Duel.IsExistingMatchingCard(filter,tp,loc,0,1,nil,e,tp) end
		Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,loc)
	end
end
function Halcyon.SummonOperation(filter,loc)
	return function(e,tp)
		if Duel.GetLocationCount(tp,LOCATION_MZONE)<1 then return end
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
		local g=Duel.SelectMatchingCard(tp,aux.NecroValleyFilter(filter),tp,loc,0,1,1,nil,e,tp)
		if #g>0 then Duel.SpecialSummon(g,0,tp,tp,false,false,POS_FACEUP_DEFENSE) end
	end
end
--Xyz Summon 1 "Halcyon" Xyz Monster, using only the given monsters if mg is given
function Halcyon.XyzFilter(c,mg)
	return c:IsSetCard(SET_HALCYON) and c:IsXyzMonster() and c:IsXyzSummonable(nil,mg)
end
function Halcyon.XyzSummon(tp,mg,ask,id,n)
	local g=Duel.GetMatchingGroup(Halcyon.XyzFilter,tp,LOCATION_EXTRA,0,nil,mg)
	if #g==0 or (ask and not Duel.SelectYesNo(tp,aux.Stringid(id,n))) then return end
	Duel.BreakEffect()
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
	local sc=g:Select(tp,1,1,nil):GetFirst()
	Duel.XyzSummon(tp,sc,nil,mg)
end
